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

  /*
  |----------------------------------------------------------
  | Steam OpenID login
  |----------------------------------------------------------
  */
  STEAM_API_KEY: Env.schema.string.optional(),
  APP_URL: Env.schema.string(),

  /*
  |----------------------------------------------------------
  | Dev login (bypasses Steam). Keep false in production.
  |----------------------------------------------------------
  */
  ALLOW_DEV_LOGIN: Env.schema.boolean(),
})
