/** Built once per deploy, so asking for it never runs a function or touches Redis. */
export const dynamic = "force-static";

export const GET = () => Response.json({ version: process.env.BUILD_VERSION });
