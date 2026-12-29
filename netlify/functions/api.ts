import serverless from "serverless-http";
import { createApiApp } from "../../api-app";

const run = serverless(createApiApp());

export const handler = async (event: any, context: any) => {
  // Netlify may pass the internal function path; map it back to /api/...
  const path = event.path.replace(/^\/\.netlify\/functions\/api/, "/api");
  return run({ ...event, path }, context);
};
