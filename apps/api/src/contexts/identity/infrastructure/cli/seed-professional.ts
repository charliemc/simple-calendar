import { createProfessional } from '#identity/domain/professional.js';
import { argon2PasswordHasherBuilder } from '#identity/infrastructure/crypto/argon2-password-hasher.js';
import { pgProfessionalRepositoryBuilder } from '#identity/infrastructure/persistence/pg-professional-repository.js';
import { loadEnv } from '#shared/infrastructure/config/env.js';
import { pgDatabaseBuilder } from '#shared/infrastructure/database/pg-database.js';
import { createPool } from '#shared/infrastructure/database/pool.js';

const TEST_PROFESSIONAL = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'test@example.com',
  name: 'Test Professional',
  password: 'test-password',
};

const { DATABASE_URL } = loadEnv(process.env);
const pool = createPool(DATABASE_URL);

try {
  const { password, ...props } = TEST_PROFESSIONAL;
  const passwordHash = await argon2PasswordHasherBuilder().hash(password);

  await pgProfessionalRepositoryBuilder({ database: pgDatabaseBuilder({ pool }) }).save(
    createProfessional({ ...props, passwordHash }),
  );

  console.log(`Seeded test professional ${props.email} with password ${password}`);
} finally {
  await pool.end();
}
