# BookMyEvent test report

**Result** • 75 of 75 tests passed

**Run date** • 13 December 2026 (IST)  
**Application revision** • `1292ac3`  
**Environment** • Windows, Node.js `22.13.1`, npm `10.9.2`, Node.js test runner

## Results

| Run | Tests | Passed | Failed | Skipped | Cancelled | Todo | Duration |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Full suite (`npm test`) | 75 | 75 | 0 | 0 | 0 | 0 | 12.70 s |
| Backend coverage run (`npm run test:coverage`) | 61 | 61 | 0 | 0 | 0 | 0 | 13.20 s |

The full suite includes 61 backend tests and 14 frontend logic tests. The coverage command reruns the backend tests only. Both commands exited successfully.

## What the suite covers

| Area | Behavior verified |
| --- | --- |
| Accounts and roles | Registration, password hashing, login, JWT validation, restricted routes, and admin provisioning |
| Event catalog | Upcoming-event listing, search by text and ranges, admin create/edit/delete, unique codes, predefined categories, and seat additions |
| Booking and inventory | Ticket-count validation, the 10-ticket account limit, concurrent bookings, prevention of overselling, and preservation of the purchase price |
| Group and cancellation flows | Budget and availability filters, price reconfirmation, partial release, ownership checks, and restoring seats before the event starts |
| Persistence and demo | File-backed SQLite persistence, existing-record migrations, seeded demo data, and serving the built single-page app |
| Frontend logic | Search parameters, featured-event eligibility, ticket quantities, admin form validation, ₹100 price steps, and cancellation eligibility |

## Backend coverage

| Lines | Branches | Functions |
| ---: | ---: | ---: |
| 98.56% | 93.08% | 100.00% |

Coverage is for backend files reported under `server/src`. Frontend browser interactions and visual layout are outside this automated run.

<details>
<summary>Coverage by file</summary>

| File under `server/src` | Lines | Branches | Functions | Uncovered lines |
| --- | ---: | ---: | ---: | --- |
| `app.ts` | 96.34% | 87.50% | 100.00% | 24-26 |
| `auth/authorization.ts` | 100.00% | 100.00% | 100.00% | — |
| `auth/grant-admin.ts` | 100.00% | 100.00% | 100.00% | — |
| `auth/password.ts` | 92.50% | 94.12% | 100.00% | 14-16 |
| `auth/router.ts` | 100.00% | 93.10% | 100.00% | — |
| `auth/token.ts` | 96.15% | 81.82% | 100.00% | 12-13 |
| `bookings/router.ts` | 97.39% | 94.12% | 100.00% | 102-104 |
| `bookings/service.ts` | 100.00% | 96.08% | 100.00% | — |
| `database.ts` | 100.00% | 91.67% | 100.00% | — |
| `demo/seed.ts` | 100.00% | 77.78% | 100.00% | — |
| `events/event-record.ts` | 100.00% | 100.00% | 100.00% | — |
| `events/router.ts` | 98.17% | 92.86% | 100.00% | 125-127 |
| `events/validation.ts` | 98.68% | 93.02% | 100.00% | 63-64 |
| `http-errors.ts` | 100.00% | 100.00% | 100.00% | — |

</details>

## Individual test results

<details>
<summary>Backend tests (61)</summary>

| # | Test case | Result |
| ---: | --- | --- |
| 1 | promotes a registered account in the application database and enables admin access | Passed |
| 2 | reports missing arguments and unknown accounts without changing existing users | Passed |
| 3 | requires a bearer token on both protected and admin routes | Passed |
| 4 | rejects malformed JWTs and tokens with invalid signatures, claims, or user IDs | Passed |
| 5 | allows a valid JWT and exposes the user identity without password data | Passed |
| 6 | requires the current SQLite admin role even when a token is still valid | Passed |
| 7 | confirms a booking, decreases seats, and stores the price and time of purchase | Passed |
| 8 | rejects invalid ticket counts and excess demand without changing seats or creating bookings | Passed |
| 9 | rejects a booking total outside the supported range without consuming seats | Passed |
| 10 | limits each account to ten confirmed tickets per event across bookings | Passed |
| 11 | enforces the per-account limit when booking requests arrive concurrently | Passed |
| 12 | requires authentication and refuses bookings for started, deleted, or missing events | Passed |
| 13 | does not oversell seats when different users book concurrently | Passed |
| 14 | restores the seat count when a booking cannot be written | Passed |
| 15 | only lets an admin add a valid number of seats and returns the updated event | Passed |
| 16 | reserves room for already booked seats when an admin adds capacity | Passed |
| 17 | allows an admin to create an event and persists its details in SQLite | Passed |
| 18 | rejects duplicate event codes and preserves the original event | Passed |
| 19 | creates only one event when concurrent requests use the same code | Passed |
| 20 | requires a valid admin token before creating an event | Passed |
| 21 | allows an event with free tickets and no seats available | Passed |
| 22 | accepts the predefined categories and Other and rejects custom categories | Passed |
| 23 | rejects invalid event details without creating a record | Passed |
| 24 | saved records survive closing and reopening the database | Passed |
| 25 | adds event deletion support to an existing database without losing events | Passed |
| 26 | migrates an existing booking with its quantity and purchase total intact | Passed |
| 27 | a fresh demo provides a working admin, two example bookings, and ten varied events for new members | Passed |
| 28 | serves built assets and the React entry point on direct navigation | Passed |
| 29 | keeps missing API routes and file requests out of the React fallback | Passed |
| 30 | releases only the selected tickets at their purchase price and rejects a stale retry | Passed |
| 31 | finds group tickets within the total budget, inventory, and account allowance | Passed |
| 32 | requires a fresh price confirmation after the event price changes | Passed |
| 33 | lists upcoming events soonest first, including events with no seats available | Passed |
| 34 | requires authentication to list upcoming events | Passed |
| 35 | returns an empty list when all events have started | Passed |
| 36 | logs in with a case-insensitive email and returns a signed JWT for the user | Passed |
| 37 | returns the same 401 error for an incorrect password and an unknown email | Passed |
| 38 | returns a clear 400 error for invalid login fields | Passed |
| 39 | returns only the user’s bookings and preserves their price when the event is changed or deleted | Passed |
| 40 | cancels a booking, returns its seats exactly once, and retains the cancelled record | Passed |
| 41 | requires sign-in for booking history and lets only the booking owner cancel | Passed |
| 42 | refuses cancellation after the event starts without returning seats | Passed |
| 43 | closes event discovery, booking, and cancellation at the start time | Passed |
| 44 | keeps a booking confirmed if returning its seats fails | Passed |
| 45 | lists past and upcoming events for admins and excludes deleted events | Passed |
| 46 | lets an admin update event details while preserving the seat inventory | Passed |
| 47 | rejects invalid updates and case-insensitive duplicate event codes without changing either event | Passed |
| 48 | preserves a legacy category during edits and only allows predefined replacements | Passed |
| 49 | requires an admin for updates and deletions and reports missing events | Passed |
| 50 | returns a client error for an incorrectly encoded event ID | Passed |
| 51 | lets an admin delete an event and removes it from the list and search | Passed |
| 52 | registers a user, stores a password hash, and returns an access token | Passed |
| 53 | rejects duplicate email addresses regardless of letter case | Passed |
| 54 | rejects invalid registration fields without creating a user | Passed |
| 55 | returns JSON errors for malformed and oversized registration bodies | Passed |
| 56 | returns 415 for an unsupported JSON charset or content encoding | Passed |
| 57 | public registration creates a regular user even if admin is requested | Passed |
| 58 | searches upcoming events by text, category, inclusive date and price ranges | Passed |
| 59 | returns clear errors for invalid search values, repeated filters, and reversed ranges | Passed |
| 60 | requires sign-in to search events | Passed |
| 61 | the runtime can write to a file-backed SQLite database | Passed |

</details>

<details>
<summary>Frontend logic tests (14)</summary>

| # | Test case | Result |
| ---: | --- | --- |
| 62 | loads the upcoming list for empty filters and encodes every search filter | Passed |
| 63 | converts alternate forms of valid numeric prices to the API decimal format | Passed |
| 64 | leaves invalid prices for the API to reject instead of rounding or discarding them | Passed |
| 65 | disables sold-out events and events at or after their start time | Passed |
| 66 | accepts only whole ticket quantities within the available seats | Passed |
| 67 | rejects quantities over ten even when more seats are available | Passed |
| 68 | sends the group quantity and total budget as distinct search criteria | Passed |
| 69 | features only bookable events and preserves the order of the upcoming list | Passed |
| 70 | creates a free event with zero seats and converts the local start time to UTC | Passed |
| 71 | preserves stored time precision and keeps inventory out of detail edits | Passed |
| 72 | accepts Other and preserves a legacy category only when editing the original event | Passed |
| 73 | validates the admin form and seat quantities | Passed |
| 74 | steps ticket prices by 100 rupees and preserves manually entered cents | Passed |
| 75 | allows cancellation only for confirmed bookings before the event starts | Passed |

</details>

## Reproduce the run

From the project root, install dependencies with `npm ci`, then run both commands.

```sh
npm test
npm run test:coverage
```
