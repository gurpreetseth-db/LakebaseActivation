# Content source conflicts and decisions

The app's learning content was built from several sources. Where they disagree, this file records what the app says and why, so a reviewer can overrule it.

Source precedence used: (1) the current Lakebase documentation at `docs.databricks.com/aws/en/oltp/projects` (checked 2026-12-02), (2) the `databricks-lakebase` agent skill for product facts the docs page does not state, (3) the Databricks blog "Lakebase holiday update", (4) the internal Field Kit deck for positioning only. The deck is Databricks-internal; no internal-only material (seller notes, discount strategy, named people, Slack channels, roadmap) is used in partner-facing content.

The documentation is the source of truth. Where it states a number, the app uses it and links to the page. Where it is silent, the app says so instead of guessing.

## Resolved by the 2026-12-02 documentation check

These were open or wrong before this check. Each now follows the documentation.

| Topic | Earlier app / source said | Documentation says | App now says |
|---|---|---|---|
| Postgres versions | 16 and 17, default 17 (skill, blog); 16, 17, 18 (deck) | 16, 17, 18 and 19; **18 is the default**; some features unavailable on 19 | 16 to 19, default 18 |
| Autoscaling ceiling | 0.5 to 32 CU | Autoscaling up to **64 CU**, spread ≤ 16 CU; fixed sizes up to 112 CU; scale to zero needs a maximum of ≤ 32 CU | 64 CU autoscaling, 32 CU for scale to zero |
| Regions | "Check availability"; blog listed 3 regions | **15 AWS regions**, including `ap-southeast-2` (Sydney); Azure regions are in the Azure Databricks docs | 15 AWS regions listed; Azure linked |
| Restore (history) window | Max 30 days; deck says 35 | **2 to 30 days, default 7**; restore creates a new root branch; 3 root branches per project | 2 to 30, default 7 |
| Branch limits | "10 unarchived branches" (skill) | **500 branches**, 3 root, 1 protected, 20 concurrently active computes | Docs figures |
| Scale-to-zero default timeout | 5 minutes (skill); 24 hours (app modules) | Production branch defaults to **24 hours**; range 60 seconds to 7 days | 24 hours |
| Change Data Feed name and stage | "Lakehouse Sync", Beta | **Lakebase Change Data Feed, Public Preview**; admin enables from the Previews page; Postgres 16, 17, 18 | Change Data Feed, Public Preview; old name noted |
| Disaster recovery stage | "Private Preview only" | Apply through the account team; manual failover; no stage label | Available by application |
| Synced-table connections | "16 per sync, 1,000 per database" | 16 per sync, counted against the project's connection limit; 20 synced tables per source | Docs figures |
| Read replicas | Instant, no data copy | Same, plus asynchronous, can autoscale and scale to zero, Data API reads can use a replica URL | Added |

## Still open: needs a human decision

| Topic | Skill | Blog | Deck | Documentation | App says | Action for reviewer |
|---|---|---|---|---|---|---|
| Provisioned tier | Retired; Autoscaling only | Not mentioned | Still describes Provisioned (connection limit "1000 for Provisioned") | Not mentioned | Autoscaling only | Confirm timing of the Provisioned migration before customer-facing claims |
| Storage per branch | 8 TB logical | "up to 8TB" (was 2 TB) | 16 TB on slide 14; slide 15 says "exceeds the 8TB limit" | "Adjustable on request"; no number | Quota adjustable on request; earlier material cites 8 TB | Confirm the current default with the program owner, then state it in the Limits tab |
| Max connections | 4,000 cap at 32 CU+ | Not stated | 4,000 | **Not on the limits page** | Approximate reference values, flagged to confirm in the console | Confirm and cite a page |
| Pricing | Not covered | Not covered | Per-second compute DBUs + monthly storage; promotions | Not covered | Model only; links to the public pricing page; no rates stored | Rates render dynamically. Supply them only if you want an in-app estimator (the Compute sizer is deliberately in CU-hours, not money) |
| Billing query | Not covered | Not covered | `billing_origin_product = DATABASE` | Not covered | Shown on Pricing page with a "verify column names" note | Verify against current billing system-table docs |
| Identity sync to Postgres roles | Not covered | Not covered | Not auto-synced | Roles are created explicitly with `databricks_create_role` | Included as a pitfall | Confirm against current docs |
| Azure regions | Not listed | Not listed | AMER, EMEA, APJ; GCP beta | AWS list only; Azure in Microsoft docs | Links to the Azure docs | Confirm Azure Australia Southeast availability |
| Default branch scale-to-zero timeout for non-production branches | 5 minutes | Not stated | Not stated | Only the production branch default is stated | Says the production branch defaults to 24 hours | Confirm what a newly created branch gets |

## Field Kit slides shown to partners

The Field Kit is built from a curated PDF cut of the deck prepared by the program owner (33 pages). 29 pages are shown;
the cover, two section dividers and a trailing blank page are not. Content is taken verbatim from that PDF.

Points to be aware of, where a slide disagrees with the rest of the app:

- **Storage limit.** The documentation now lists the per-branch storage quota as adjustable on request. Slide 14 still reads "16TB of Storage", and slide 15 says both "Size > 16TB" and "Dataset exceeds the 8TB limit". Both slides carry a note. Correcting slide 14 in the deck and rebuilding would let the note on that slide be removed.
- **Restore window.** The deck says up to 35 days; the documentation says 2 to 30 days (default 7). Treat the documentation as correct.
- **Slide 20 (Pricing)** states a launch promotion (50% off compute through January 31, 2027) and a billing start date. These
  change; the slide carries a note to confirm on the official pricing page, and the app's Pricing page stores no rates.
- **Slide 15 (Qualification)** is written as seller guidance ("Walk Away", "you should win your first proof-point"). It is shown as
  provided.

(The earlier "1000 for Lakebase provisioned" wording on slide 14 has been removed from the deck.)

## How the Explorer stays honest

`app/config/content/explorer.json` holds the What's new feed, the limits table, the scenario chooser and the Compute sizer rules. Every row names the
documentation page it came from, and `asOf` records when the figures were last checked. When you re-check the docs, update the value and `asOf` together;
the Compute sizer's rules are unit-tested (`app/client/src/lib/sizer.test.ts`), so change the test with the rule.

## Known gaps

- The sample usage query and the Postgres-role note come from the deck only.
- The CLI syntax in the lab snippets comes from the Lakebase agent skill. `update-branch` for protecting a branch follows the documented `update-*` pattern, and its label tells the reader to confirm with `-h`.
- The BM25 index DDL is not shown in the labs because the documentation page gives the index type (`lakebase_bm25`) but this app has not verified the full statement; the lab points to the Lakebase Search page.
- Not every Lakebase documentation page was read in full; the Explorer lists what was verified.
