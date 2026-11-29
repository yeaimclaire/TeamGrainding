# UX contract

The farmer audience is Indonesian-speaking horticulture farmers working outdoors on mobile web. The manager audience is group staff monitoring records from a desktop browser. Dates and times use the Jakarta timezone. Dates shown in native pickers and the picker controls themselves use the device's browser and language settings. Scope and status choices follow the provisional Clarissa baseline for the isolated dataset.

## Canonical UI Map

| Capability | Canonical owner | Source of truth | Allowed variants | Verification |
|---|---|---|---|---|
| Select/Listbox | Native select rendered by FormField | DESIGN.md and this contract | Form input or URL-backed list filter | Browser keyboard and workflow tests |
| Segmented filter | SegmentedControl (toggle buttons in a labelled group) | DESIGN.md and this contract | URL-backed status filter with up to five fixed choices | Browser workflow and axe tests |
| Date | DateField | Jakarta calendar and domain API | Planned date or date of past activity | Browser and API tests |
| Form | WorkForm and FormField | Backend input contracts and this document | Create, decision, reasoned correction | Browser validation and API tests |
| Scrollbar | src/styles/app.css | DESIGN.md and tokens.css | Document and scrollable modal | Static audit and narrow viewport checks |
| Toast | AppState and ToastRegion | This contract | Success acknowledgement | Browser workflow |
| CRUD | Farmer routes and backend domain | Clarissa baseline and provisional decisions | Detail after create, same view after a related write | API and browser workflow |

## Behavior

- Record forms use the same dialog, inline errors, and save feedback. Invalid fields keep their values and receive focus. A dirty form confirms before in-app navigation discards its contents.
- New plans and residue records open the saved detail. Other writes return to the owning detail or review. Critical failures remain in the form with the entered values.
- A failed network save retains the request key and exact submitted values for retry. The user can retry a confirmed validation error with new values. There is no offline write queue. Review conflicts refresh the current target and keep the draft available for correction.
- The origin determines whether a same-context harvest link is required. Treatment methods are searchable by native type-ahead and listed alphabetically. An estimate, an actual quantity, and a reasoned closure are distinct data.
- An active harvest plan opens **Tinjau Rencana**. Petani can maintain or revise plans in their own cultivation contexts. Pengelola can record either decision on behalf of the farmer when both the farmer and plot belong to the manager's group. The server enforces these scopes and records the identities and timestamp.
- Both decisions save immediately and return to **Tinjau Rencana**. Changing the date or quantity requires a reason and adds an immutable history entry. Saving the same date and quantity records **Pertahankan Rencana**. **Riwayat Perubahan** shows the actor, the represented farmer when applicable, and the previous and new values for a revision.
- Target, estimate, and actual harvest are separate. Estimates are advisory. A missing, stale, or failed estimate leaves both decisions available.

## Workspace navigation

- The workspace picker links to `/petani` and `/pengelola`. Bookmarked farmer paths redirect with their query parameters. Farmer bottom navigation remains available in desktop previews.
- The desktop dashboard reads group-scoped records, keeps month, commodity and residue-status filters in the URL, and opens details in the same workspace. The month filter uses the plan target date and the residue record date. CSV exports use the filtered rows.
- The existing farmer identity and local manager session use the same stored records. The manager session is scoped to manager endpoints, leaving farmer navigation available concurrently. The manager dashboard offers monitoring and exports. A manager can open **Tinjau Rencana** from a harvest detail. Coordinator authentication remains an integration dependency.
