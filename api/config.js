import {publicConfig, send} from '../lib/core.mjs'

// Public client configuration (Supabase URL + publishable key). Empty in local dev = polling mode.
export default function handler(req, res) { send(res, 200, publicConfig()) }
