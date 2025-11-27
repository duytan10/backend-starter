import { Exclude } from 'class-transformer';
import { RefreshToken } from 'src/auth/entities/refresh-token.entity';
import { UserRole } from 'src/common/enums/user-role.enum';
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255, unique: true })
  @Index()
  email: string;

  @Column({ type: 'varchar', length: 255, name: 'password_hash' })
  @Exclude()
  passwordHash: string;

  @Column({ type: 'varchar', length: 255, name: 'full_name' })
  fullName: string;

  @Column({ type: 'enum', enum: UserRole, default: UserRole.USER })
  role: UserRole;

  @Column({ type: 'boolean', default: false, name: 'is_active' })
  isActive: boolean;

  @Column({
    type: 'varchar',
    length: 255,
    nullable: true,
    name: 'activation_token',
  })
  @Exclude()
  activationToken: string | null;

  @Column({
    type: 'timestamp',
    nullable: true,
    name: 'activation_token_expires',
  })
  @Exclude()
  activationTokenExpires: Date | null;

  @Column({
    type: 'varchar',
    length: 255,
    nullable: true,
    name: 'password_reset_token',
  })
  @Exclude()
  passwordResetToken: string | null;

  @Column({ type: 'timestamp', nullable: true, name: 'password_reset_expires' })
  @Exclude()
  passwordResetExpires: Date | null;

  @CreateDateColumn({ type: 'timestamp with time zone', name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamp with time zone', name: 'updated_at' })
  updatedAt: Date;

  // Relations
  @OneToMany(() => RefreshToken, (refreshToken) => refreshToken.user)
  refreshTokens: RefreshToken[];

  // Helper methods
  isOwner(): boolean {
    return this.role === UserRole.OWNER;
  }

  isAccountActivated(): boolean {
    return this.isActive;
  }
}
