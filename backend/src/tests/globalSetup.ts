import { MongoMemoryReplSet } from 'mongodb-memory-server';

export default async function globalSetup() {
  const instance = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const uri = instance.getUri('hardware_wholesale_test');
  process.env.MONGO_URI = uri;
  (global as any).__MONGOINSTANCE = instance;
}
