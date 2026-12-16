# GitHub Actions deployment

The CI workflow runs on pushes and pull requests to `main`.

The Cloudflare Pages workflow deploys the built `dist/` directory after pushes to `main`, once these repository Actions secrets are configured:

- `CLOUDFLARE_API_TOKEN`: Cloudflare API token with Cloudflare Pages edit permissions.
- `CLOUDFLARE_ACCOUNT_ID`: Cloudflare account ID.

The target Pages project is `noshaabstudio`. Create that Pages project in Cloudflare first if it does not exist. Secrets are never stored in the repository.