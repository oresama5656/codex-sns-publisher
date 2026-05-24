import { readFile } from "node:fs/promises";
import { stripBom } from "../utils/json.js";

export async function loadPost(postPath) {
  const raw = await readFile(postPath, "utf8");
  const post = JSON.parse(stripBom(raw));

  validatePost(post);

  return post;
}

export function validatePost(post) {
  if (!post || typeof post !== "object") {
    throw new Error("Queue item must be a JSON object.");
  }

  if (!post.id || typeof post.id !== "string") {
    throw new Error("Queue item requires a string id.");
  }

  if (post.channel !== "x") {
    throw new Error("Only channel 'x' is supported in this slice.");
  }

  if (post.status !== "approved") {
    throw new Error("Queue item status must be 'approved'.");
  }

  if (!post.post_text || typeof post.post_text !== "string") {
    throw new Error("Queue item requires post_text.");
  }
}
