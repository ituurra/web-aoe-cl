/*
|--------------------------------------------------------------------------
| Environment variables service
|--------------------------------------------------------------------------
|
| The `Env.create` method creates an instance of the Env service. The
| service validates the environment variables and also cast values
| to JavaScript data types.
|
*/

import { Env } from '@adonisjs/core/env'

export default await Env.create(new URL('../', import.meta.url), {
  NODE_ENV: Env.schema.enum(['development', 'production', 'test'] as const),
  PORT: Env.schema.number(),
  APP_KEY: Env.schema.string(),
  HOST: Env.schema.string({ format: 'host' }),
  LOG_LEVEL: Env.schema.string(),

  /*
  |----------------------------------------------------------
  | Variables for configuring session package
  |----------------------------------------------------------
  */
  SESSION_DRIVER: Env.schema.enum(['cookie', 'memory'] as const),

  /*
  |----------------------------------------------------------
  | MongoDB
  |----------------------------------------------------------
  */
  MONGO_URI: Env.schema.string(),

  APP_URL: Env.schema.string(),

  /*
  |----------------------------------------------------------
  | Login con Discord (OAuth2). Las credenciales salen de
  | https://discord.com/developers/applications
  |----------------------------------------------------------
  */
  DISCORD_CLIENT_ID: Env.schema.string.optional(),
  DISCORD_CLIENT_SECRET: Env.schema.string.optional(),

  /*
  |----------------------------------------------------------
  | Id del servidor de Discord de la comunidad. Si esta puesto,
  | solo sus miembros pueden entrar. Vacio = entra cualquiera.
  |----------------------------------------------------------
  */
  DISCORD_GUILD_ID: Env.schema.string.optional(),

  /*
  |----------------------------------------------------------
  | Ids de Discord que son administradores siempre, separados por coma.
  |----------------------------------------------------------
  */
  ADMIN_DISCORD_IDS: Env.schema.string.optional(),

  /*
  |----------------------------------------------------------
  | Dev login (bypasses Discord). Keep false in production.
  |----------------------------------------------------------
  */
  ALLOW_DEV_LOGIN: Env.schema.boolean(),

  /*
  |----------------------------------------------------------
  | Interprete de Python que analiza las repeticiones subidas.
  | Vacio = el del entorno virtual .venv del proyecto, y si no
  | existe, el "python" del sistema.
  |----------------------------------------------------------
  */
  PYTHON_BIN: Env.schema.string.optional(),
})
