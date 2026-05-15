import { createWorker } from './index';

const worker = createWorker(
  {
    'hello.world': async (params: any) => {
      console.log('Executing hello.world with params:', params);
      return { message: 'Hello, World!', params };
    },
    'email.send': async (params: any) => {
      console.log('Sending email:', params);
      return { status: 'sent', recipient: params.to };
    },
    'data.process': async (params: any) => {
      console.log('Processing data:', params);
      await new Promise(resolve => setTimeout(resolve, 2000));
      return { processed: true, items: params.items?.length || 0 };
    }
  },
  {
    name: 'worker-1',
    hostname: 'localhost',
    port: 4000,
    schedulerUrl: 'http://localhost:3000',
    tags: ['default', 'email', 'data'],
    maxParallel: 5
  }
);

worker.start();
