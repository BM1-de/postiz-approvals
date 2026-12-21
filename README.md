# Postiz Approvals by BM1

[Deutsch](README.de.md) · [Installation](INSTALL.md) · [AGPL-3.0-only](LICENSE)

Give clients an **Approve** button on the existing Postiz preview link. A reviewer enters a name, checks the draft and confirms it without creating an account. Editors keep control over scheduling.

Independent community add-on for **self-hosted, single-organization Postiz**. This is an early release for operators comfortable with nginx and PostgreSQL. It runs alongside Postiz and requires two database triggers. It is not an official Postiz plugin.

| Review a draft | Configure a group |
| --- | --- |
| ![Guest approval dialog](docs/review-en.png) | ![Group controls and separate recipient lists](docs/settings-en.png) |

*Screenshots use synthetic examples.*

## Using it

1. Open the Postiz calendar, expand the channel list and click the pencil next to a group. Admins can enable approvals and optionally require them before scheduling. Start with one test group. All switches default to off.
2. Save the final text, media, channel and intended time as a draft. Share its existing preview link. Review each channel separately.
3. Reviewers can comment using **Post** or select **Approve**, enter their name and confirm. The first approval of that revision wins. The name and time are visible to anyone with the link.
4. Reload the preview before scheduling. Changes to content, media references, settings or timing may require fresh approval. Scheduling remains a manual action.

**Trust model:** possession of the link is sufficient. Names are self-reported. Only share links with people who may review and approve the post. Do not rely on this as proof of identity or a legally binding signature.

## Notifications

Enable email separately for comments and approvals. Use commas, semicolons or new lines to add up to 30 additional addresses per event. Each recipient gets a separate email with the preview link. No message is sent when the recipient list is empty.

The add-on can attribute new posts created through the proxied web editor. Existing posts, API and MCP posts, and editor requests that bypass the proxy may have no known author. Configure group recipients for these cases. The worker retries failed deliveries up to five times in total.

## Scope and limits

- Optional enforcement checks entry into the Postiz queue, including API writes. It does not recall already scheduled posts. Changing a scheduled post may require returning it to draft first. Check the calendar for partial success before retrying a multi-channel submission.
- The integration uses Postiz page markup, API responses and database fields. Updates can affect compatibility. Replacing a media file at the same URL without updating Postiz may go undetected.
- The UI supports German and English. Notification language is set per installation. The public service uses PostgreSQL in team mode. SQLite is retained for isolated legacy tests.
- No separate request-changes state, automatic scheduling or verified reviewer accounts. Use comments for revisions.

## Development

Use Node.js 24 and Docker Compose v2 or newer. The browser tests use locally installed Google Chrome, or Playwright Chromium with CI=true.

```sh
npm ci --ignore-scripts
UI_TEST=1 node --test test.mjs settings-test.mjs
sh tests/integration.sh
node tests/upstream.mjs
```

The integration script creates a disposable internal network and a synthetic PostgreSQL fixture. It uses a mock mailbox. To change the test subnet set TEST_SUBNET. The upstream check reads source markers on main or a tag specified by POSTIZ_REF. It catches some changes in assumptions and cannot certify a complete Postiz release. Run the [staging checklist](INSTALL.md#verify) before upgrades.

[Postiz project](https://github.com/gitroomhq/postiz-app) · [Upstream discussion on client approval](https://github.com/gitroomhq/postiz-app/issues/2570)

<!-- bm1-verweise:start -->

## More from BM1

| Project | Purpose |
| ------- | ------- |
| [Fedbk](https://github.com/BM1-de/fedbk-extension) | Send website feedback with a screenshot from your browser |
| [File No-Index](https://github.com/BM1-de/file_noindex) | Exclude individual TYPO3 files from search engine indexing |
| [RatingStar TYPO3](https://github.com/BM1-de/ratingstar-typo3) | Display the RatingStar seal in TYPO3 |

## About BM1

<a href="https://bm1.de"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/bm1/logo-bm1-negativ.svg"><img src="docs/bm1/logo-bm1.svg" alt="BM1" width="180"></picture></a>

Built and maintained by [BM1](https://bm1.de), Baumgärtner Marketing GmbH from
Bayreuth, Germany: an agency for [websites](https://bm1.de/websites/),
[web development](https://bm1.de/webentwicklung/), [SEO](https://bm1.de/seo/)
and [custom digital solutions](https://bm1.de/digitale-spezial-themen/). If you need
help with Postiz, your website or a custom integration, [talk to us](https://bm1.de/kontakt/).

<!-- bm1-verweise:end -->
