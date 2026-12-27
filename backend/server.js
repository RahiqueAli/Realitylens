import {server} from './api.js'
import {repository} from './database.js'

const {DATABASE_URL, APP_ORIGIN, PORT = 10000} = process.env
if (!DATABASE_URL || !APP_ORIGIN || new URL(APP_ORIGIN).origin !== APP_ORIGIN)
  throw Error('Set DATABASE_URL and the exact APP_ORIGIN without a trailing slash')
const app = server(repository(DATABASE_URL), APP_ORIGIN)
app.listen(Number(PORT), '0.0.0.0')
process.on('SIGTERM', () => app.close())
