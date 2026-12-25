process.env.DATABASE_PATH = 'memory';
process.env.SESSION_SECRET = 'test-secret-for-unit-tests-only-32chars';
process.env.RATE_LIMIT_DISABLED = '1';
process.env.LOG_SILENT = '1';
delete process.env.DATABASE_URL;
