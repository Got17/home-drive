# Off-site backup storage cost

Research date: 2026-08-13. Prices are USD, exclude tax, currency conversion,
backup software, and the home internet connection. Calculations use decimal GB
(`1 TB = 1,000 GB`) and assume the stated amount remains stored for a full
month. Provider billing units can differ.

## Monthly storage estimate

| Stored data | Backblaze B2 | Cloudflare R2 Standard | Cloudflare R2 Infrequent Access | Wasabi Pay as You Go |
| ---: | ---: | ---: | ---: | ---: |
| 100 GB | $0.63 | $1.35 | $1.00 | $7.99 minimum |
| 250 GB | $1.67 | $3.60 | $2.50 | $7.99 minimum |
| 500 GB | $3.41 | $7.35 | $5.00 | $7.99 minimum |
| 1,000 GB | $6.88 | $14.85 | $10.00 | $7.99 minimum |

The B2 and R2 Standard estimates deduct their 10 GB monthly free storage
allowance. R2 Infrequent Access has no storage free tier. Wasabi bills at least
1 TB in its billing units (1,024 GB), so every example above incurs its $7.99
minimum monthly charge.

These figures are steady-state storage only. Versions, deleted-but-retained
objects, database dumps, and backup history increase the amount stored.

## Provider facts

### Backblaze B2

- Storage costs $6.95/TB-month ($0.00695/GB-month), is metered by byte-hour,
  and the first 10 GB is free. There is no minimum file size or storage-duration
  charge.
- Uploads are free. Downloads are free up to three times the average monthly
  stored amount; excess egress costs $0.01/GB.
- Class A, B, and C API calls are free for pay-as-you-go accounts. Class D
  event-notification calls include 2,500 per day, then cost $0.004 per 10,000.

Sources: [B2 pricing](https://www.backblaze.com/cloud-storage/pricing),
[B2 transaction pricing](https://www.backblaze.com/cloud-storage/transaction-pricing).

### Cloudflare R2

- Standard storage costs $0.015/GB-month. Its monthly free tier includes 10
  GB-month, 1 million Class A operations, and 10 million Class B operations.
  Additional Class A and B operations cost $4.50/million and $0.36/million,
  respectively. Standard has no retrieval charge or minimum storage duration.
- Infrequent Access costs $0.01/GB-month with no free tier, has a 30-day minimum
  storage duration, and charges $0.01/GB retrieved. Class A and B operations
  cost $9/million and $0.90/million, with no free allocation.
- Internet egress is free for both classes. Cloudflare rounds storage,
  retrieval, and operations up to their next billing unit; this can matter for
  a small Infrequent Access backup.

Source: [R2 pricing](https://developers.cloudflare.com/r2/pricing/).

### Wasabi

- Pay as You Go costs $7.99/TB-month ($0.0078/GB-month), but has a 1 TB (1,024
  GB) minimum monthly charge.
- Uploads and API requests are free under its acceptable-use policy. Egress is
  free when monthly egress is no greater than active storage; Wasabi may limit
  or suspend regularly excessive use.
- Each object has a 90-day minimum storage duration. Deleting or replacing an
  object earlier creates a charge for the remaining duration.

Sources: [Wasabi Pay as You Go FAQ](https://wasabi.com/pricing/faq),
[Wasabi product terms](https://wasabi.com/product-terms),
[Wasabi minimum monthly charge](https://docs.wasabi.com/docs/how-does-wasabis-monthly-minimum-storage-charge-work).

## Recommendation

**Inference:** Backblaze B2 is the best starting point for this small personal
backup. It has the lowest actual bill below 1 TB, no retention-duration penalty,
and enough included egress for an ordinary full disaster restore. At 500 GB,
budget about **$3.41/month** for the current stored bytes, or roughly **$41/year**;
at 1,000 GB, budget about **$6.88/month**, or roughly **$83/year**.

Cloudflare R2 Standard is a reasonable alternative when completely unrestricted
free egress is worth paying roughly twice B2's storage price. R2 Infrequent
Access is less predictable for a changing backup because restores incur a
retrieval fee and operations have no free tier. Wasabi becomes competitive near
1 TB, but its monthly minimum and 90-day deleted-object billing make it a poorer
fit while this project is small and backup contents change frequently.

The estimate should be revisited after choosing retention and version-history
rules: a nominal 500 GB library can require materially more than 500 GB of
backup storage.
