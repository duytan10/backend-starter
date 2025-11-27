import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { User } from 'src/users/entities/user.entity';
import { MoreThan, Repository } from 'typeorm';
import { RefreshToken } from './entities/refresh-token.entity';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { EmailService } from 'src/email/email.service';
import { RegisterDto } from './dto/register.dto';
import {
  LoginResponseDto,
  RefreshTokenResponseDto,
  RegisterResponseDto,
  UserResponseDto,
} from './dto/auth-response.dto';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { UserRole } from 'src/common/enums/user-role.enum';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto, ResendActivationDto } from './dto/auth.dto';

export interface JwtPayload {
  sub: string;
  email: string;
  role: UserRole;
}

@Injectable()
export class AuthService {
  private readonly accessTokenExpiresIn: number;
  private readonly refreshTokenExpiresIn: number;
  private readonly activationTokenExpiresIn: number;
  private readonly saltRounds = 12;

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(RefreshToken)
    private readonly refreshTokenRepository: Repository<RefreshToken>,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly emailService: EmailService,
  ) {
    this.accessTokenExpiresIn = this.configService.get<number>(
      'jwt.accessTokenExpiresIn',
      900, // 15 minutes default
    );
    this.refreshTokenExpiresIn = this.configService.get<number>(
      'jwt.refreshTokenExpiresIn',
      604800, // 7 days default
    );
    this.activationTokenExpiresIn = this.configService.get<number>(
      'jwt.activationTokenExpiresIn',
      86400, // 24 hours default
    );
  }

  async register(registerDto: RegisterDto): Promise<RegisterResponseDto> {
    const { email, password, fullName } = registerDto;

    // Check if user already exist
    const existingUser = await this.userRepository.findOne({
      where: { email: email.toLowerCase() },
    });

    if (existingUser)
      throw new ConflictException('User with this email already exists');

    // Hash password
    const passwordHash = await bcrypt.hash(password, this.saltRounds);

    // Generate activation token
    const activationToken = this.generateSecureToken();
    const activationTokenExpires = new Date(
      Date.now() + this.activationTokenExpiresIn * 1000,
    );

    // Create user
    const user = this.userRepository.create({
      email: email.toLowerCase(),
      passwordHash,
      fullName,
      role: UserRole.USER,
      isActive: false,
      activationToken,
      activationTokenExpires,
    });

    await this.userRepository.save(user);

    // Send activation email
    await this.emailService.sendActivationEmail(
      user.email,
      user.fullName,
      activationToken,
    );

    return {
      message:
        'Registration successful. Please check your email to activate your account.',
      userId: user.id,
    };
  }

  async login(
    loginDto: LoginDto,
    deviceInfo?: string,
    ipAddress?: string,
  ): Promise<LoginResponseDto> {
    const { email, password } = loginDto;

    // Find user
    const user = await this.userRepository.findOne({
      where: { email: email.toLowerCase() },
    });

    if (!user) throw new UnauthorizedException('Invalid email or password');

    // Vefify password
    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);

    if (!isPasswordValid)
      throw new UnauthorizedException('Invalid email or password');

    // Check if account is activated
    if (!user.isActive)
      throw new UnauthorizedException(
        'Account is not activated. Please check your email for the activation link.',
      );

    // Generate token
    const token = await this.generateTokens(user, deviceInfo, ipAddress);

    return { ...token, user: this.mapUserToResponse(user) };
  }

  async logout(refreshToken: string): Promise<void> {
    const tokenHash = this.hashToken(refreshToken);

    const token = await this.refreshTokenRepository.findOne({
      where: { tokenHash },
    });

    if (token) {
      token.isRevoked = true;
      await this.refreshTokenRepository.save(token);
    }
  }

  async logoutAllDevices(userId: string): Promise<void> {
    await this.refreshTokenRepository.update(
      { userId, isRevoked: false },
      { isRevoked: true },
    );
  }

  async refreshAccessToken(
    refreshTokenDto: RefreshTokenDto,
  ): Promise<RefreshTokenResponseDto> {
    const { refreshToken } = refreshTokenDto;

    // Veryfy JWT
    let payload: JwtPayload;
    try {
      payload = this.jwtService.verify<JwtPayload>(refreshToken, {
        secret: this.configService.get<string>('jwt.refreshSecret'),
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    // Check if token exists and valid in database
    const tokenHash = this.hashToken(refreshToken);
    const storedToken = await this.refreshTokenRepository.findOne({
      where: { tokenHash },
      relations: ['user'],
    });

    if (!storedToken || !storedToken.isValid())
      throw new UnauthorizedException('Invalid or expired refresh token');

    // Generate new access token
    const accessToken = this.generateAccessToken(storedToken.user);

    return { accessToken, expiresIn: this.accessTokenExpiresIn };
  }

  async activateAccount(token: string): Promise<{ message: string }> {
    const user = await this.userRepository.findOne({
      where: {
        activationToken: token,
        activationTokenExpires: MoreThan(new Date()),
      },
    });

    if (!user)
      throw new BadRequestException(
        'Invalid or expired activation token. Please request a new activation email.',
      );

    if (user.isActive)
      throw new BadRequestException('Account is already activated');

    user.isActive = true;
    user.activationToken = null;
    user.activationTokenExpires = null;

    await this.userRepository.save(user);

    return { message: 'Account activated successfully. You can now log in.' };
  }

  async resendActivationEmail(
    resendActivationDto: ResendActivationDto,
  ): Promise<{ message: string }> {
    const { email } = resendActivationDto;

    const user = await this.userRepository.findOne({
      where: { email: email.toLowerCase() },
    });

    if (!user)
      return {
        message:
          'If an account exists with this email, a new activation link has been sent.',
      };

    if (user.isActive)
      throw new BadRequestException('Account is already activated');

    // Generate new activation token
    const activationToken = this.generateSecureToken();
    const activationTokenExpires = new Date(
      Date.now() + this.activationTokenExpiresIn * 1000,
    );

    user.activationToken = activationToken;
    user.activationTokenExpires = activationTokenExpires;

    await this.userRepository.save(user);

    await this.emailService.sendActivationEmail(
      user.email,
      user.fullName,
      activationToken,
    );

    return {
      message:
        'If an account exists with this email, a new activation link has been sent.',
    };
  }

  async validateUserByJwt(payload: JwtPayload): Promise<User | null> {
    const user = await this.userRepository.findOne({
      where: { id: payload.sub },
    });

    if (!user || !user.isActive) return null;

    return user;
  }

  async getUserById(userId: string): Promise<User | null> {
    return this.userRepository.findOne({ where: { id: userId } });
  }

  private async generateTokens(
    user: User,
    deviceInfo?: string,
    ipAddress?: string,
  ): Promise<{ accessToken: string; refreshToken: string; expiresIn: number }> {
    const accessToken = this.generateAccessToken(user);
    const refreshToken = await this.generateRefreshToken(
      user,
      deviceInfo,
      ipAddress,
    );

    return { accessToken, refreshToken, expiresIn: this.accessTokenExpiresIn };
  }

  private generateAccessToken(user: User): string {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
    };

    return this.jwtService.sign(payload, {
      secret: this.configService.get<string>(
        'jwt.accessSecret',
        'default-secret',
      ),
      expiresIn: this.accessTokenExpiresIn,
    });
  }

  private async generateRefreshToken(
    user: User,
    deviceInfo?: string,
    ipAddress?: string,
  ): Promise<string> {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
    };

    const refreshToken = this.jwtService.sign(payload, {
      secret: this.configService.get<string>('jwt.refreshSecret'),
      expiresIn: this.refreshTokenExpiresIn,
    });

    // Store refresh token in database
    const tokenHash = this.hashToken(refreshToken);
    const expiresAt = new Date(Date.now() + this.refreshTokenExpiresIn * 1000);

    const refreshTokenEntity = this.refreshTokenRepository.create({
      userId: user.id,
      tokenHash,
      expiresAt,
      deviceInfo,
      ipAddress,
    });

    await this.refreshTokenRepository.save(refreshTokenEntity);

    return refreshToken;
  }

  private generateSecureToken(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  private mapUserToResponse(user: User): UserResponseDto {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      isActive: user.isActive,
      createdAt: user.createdAt,
    };
  }
}
