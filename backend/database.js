import {neon} from '@neondatabase/serverless'

export function repository(url) { return postgresRepository(neon(url)) }

export function postgresRepository(sql) {
  return {
    async ready() {
      await sql`SELECT revision FROM public.review_spaces LIMIT 0`
    },
    async read(hash) {
      const [space] = await sql`SELECT reviews, revision FROM public.review_spaces WHERE key_hash = ${hash}`
      return space || {revision: 0, reviews: {}}
    },
    async save(hash, revision, reviews) {
      const payload = JSON.stringify(reviews)
      const [row] = revision === 0
        ? await sql`INSERT INTO public.review_spaces(key_hash, reviews)
                    VALUES (${hash}, ${payload}::jsonb)
                    ON CONFLICT DO NOTHING RETURNING revision`
        : await sql`UPDATE public.review_spaces SET reviews = ${payload}::jsonb,
                    revision = revision + 1, updated_at = now()
                    WHERE key_hash = ${hash} AND revision = ${revision} RETURNING revision`
      return row || null
    },
    async remove(hash, revision) {
      const [row] = await sql`DELETE FROM public.review_spaces
          WHERE key_hash = ${hash} AND revision = ${revision} RETURNING revision`
      return !!row
    }
  }
}
