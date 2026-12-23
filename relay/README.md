# Relay for one-tap sharing

Optional. Without it, people share store maps with their GitHub account.
With it, anyone can share with one tap and no account.

The relay is a Cloudflare Worker on the free plan. It stores nothing: it checks
each shared map and files it as an issue in this repository, where the
"Community layout" workflow merges it. All maps end up in the same files in
`community/`, however they arrive.

## Set up

1. Create a GitHub account for the relay (recommended, so that relayed maps are
   told apart from your own), or use your own account.
2. With that account, create a fine-grained access token limited to this
   repository with the permission **Issues: read and write**.
3. In this folder:

   ```bash
   npx wrangler deploy
   ```

   ```bash
   npx wrangler secret put GITHUB_TOKEN
   ```

4. In the repository settings, add the Actions variable `RELAY_USER_ID` with the
   numeric id of the relay's GitHub account (shown at `https://api.github.com/users/<name>`).
5. Put the Worker's address into `RELAY_URL` in `custom_components/shopmap/app/core/community.js`.
6. In the Cloudflare dashboard, add a rate limiting rule for the Worker
   (for example 10 requests per minute per IP address).

## Limits to know

- Each shared map is one GitHub issue and one workflow run. That is fine for
  thousands of contributions a month. Beyond that, move the merge step into the
  Worker with a database.
- People without an account are counted per device. Someone determined can
  reset that, so step 6 matters.
