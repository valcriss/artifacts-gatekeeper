import { createServer } from "./main.js";

const bootstrap = async () => {
  const app = await createServer();
  await app.listen({ port: Number(process.env.PORT ?? 3000), host: "0.0.0.0" });
};

bootstrap().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

