import { startServer } from './server/index.ts';

startServer().catch((err) => {
  console.error('[SkillCircle] Fatal startup error:', err);
  process.exit(1);
});
