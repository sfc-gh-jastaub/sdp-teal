# ROLLBACK — DCE Calc Engine v3

## When to use
If the Declarative Calculation Engine (DCE) causes issues, follow these steps
to revert to the V2 state.

## Rollback steps

### 1. Database rollback (instant — zero-copy swap)
```sql
ALTER SCHEMA FDF_MERIDIAN.FACTS SWAP WITH FDF_MERIDIAN.FACTS_BACKUP_PRECALC;
```
This restores the entire FACTS schema to the pre-DCE state.

### 2. Code rollback
The V3 backup is at:
```
Meridian Spirits Company_v3build_backup_20260819_094000/
```
Copy the original src/lib/data-cube.ts and src/app/admin/chart-of-accounts/page.tsx from there.

### 3. Redeploy
Build and push a new image (without the DCE files), then ALTER SERVICE.

### 4. Verify
Check that Phase 4F integrity tests 1–17 pass and the Financial Statements page loads correctly.

## Cleanup (after sign-off only)
```sql
DROP SCHEMA FDF_MERIDIAN.FACTS_BACKUP_PRECALC;
```

## Files added by DCE (safe to delete on rollback)
- db/10_dce_schema.sql
- db/11_dce_seed_cpg.sql
- db/12_calc_view.sql
- src/lib/calc-engine.ts
- src/app/api/coa/formulas/route.ts
- src/app/api/coa/formulas/validate/route.ts
- src/app/api/coa/formulas/recalc-preview/route.ts
- src/app/api/coa/ai-suggest-formulas/route.ts
