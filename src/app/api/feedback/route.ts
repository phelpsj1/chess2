import { fileIssue, readFeedback, toIssue } from "@/server/feedback";
import { readBody, respond } from "@/server/http";
import { limitFeedback } from "@/server/limit";
import { Refused } from "@/server/room";

/** Files a player's feedback as a public GitHub issue. */
export async function POST(request: Request) {
  return respond(async (store) => {
    const token = process.env.GITHUB_ISSUES_TOKEN;
    if (!token) throw new Refused("Feedback is not set up yet", 503);
    const finish = readFeedback(await readBody(request));
    await limitFeedback(store, request);
    const issue = toIssue(finish(), {
      browser: request.headers.get("user-agent"),
      commit: process.env.VERCEL_GIT_COMMIT_SHA,
    });
    return Response.json({ url: await fileIssue(token, issue) });
  });
}
