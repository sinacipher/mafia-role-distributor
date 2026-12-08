# Mafia Legendary source data — 8 December 2026

## Scope

The initial catalogue is based on the user's attached, page-by-page extraction from `https://mafialegendary.com/scenarios`. It contains exactly these 16 scenarios and 34 player-count versions:

1. کاور — 10, 12, 13
2. کاپو — 10
3. شرلوک — 11, 13
4. جک — 11, 13
5. نماینده — 10, 12, 13
6. دربار — 10, 13
7. میتیک — 12
8. تکاور — 10, 12, 13
9. مذاکره‌کننده — 10, 12, 13
10. پدرخوانده — 11, 13
11. جراح — 10, 12
12. بازپرس — 10, 12, 13
13. تارگت — 10, 12, 13
14. هانیبال — 10, 12
15. زئوس — 10
16. دنتیست — 12

## Deck construction rule

The supplied extraction contains role names and supported player counts, but it does not provide exact card multiplicities for every version. The application does not present those missing multiplicities as if the source specified them. Instead, it implements the explicit rule requested by the user:

- One selectable pool entry is created for each role listed in the extraction.
- When the role pool is larger than the selected player count, a cryptographically shuffled subset is selected without replacement.
- When the pool is smaller than the selected player count, the remaining seats are filled with شهروند ساده.
- The selected roles are shuffled again before assignment.
- All listed versions are enabled and selectable.
- The user can edit role names, teams, descriptions, pool entries, and weighting in the configuration screen.

The `verified` flag is used by the UI as an activation gate for a structurally valid role pool. It is not a claim that the source provided exact fixed frequencies for all player-count variants.

## Role-team labels

The application preserves the source's table sections. Rows under «تیم مافیا»، «تیم شهروند» and «نقش‌های مستقل» are assigned those teams. Rows under «سایر نقش‌ها» remain `other`, because the supplied extraction does not establish a more specific team for them.

## Dentist descriptions

The detailed ability descriptions for گادفادر، چرچیل، دکستر، کارآگاه، اسنایپر، پزشک، شهروند ساده، محافظ، تفنگ دار and دنتیست are stored on their respective role records, following the supplied extraction.

## Explicit exclusions

Only the supplied Mafia Legendary role data is included in the initial application catalogue.
