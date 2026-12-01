import { app } from "./app";
import { env } from "./config/env";

if (env.NODE_ENV !== "production") {
  app.listen(env.PORT, () => console.log(`StudyFlow API disponível na porta ${env.PORT}`));
}
