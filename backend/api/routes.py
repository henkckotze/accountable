"""The routers that need sign-in. main.py puts every one of them behind the token check."""

from backend.api import activities, contacts, dashboard, deals, organizations, search

ROUTERS = [
    search.router,
    dashboard.router,
    organizations.router,
    contacts.router,
    deals.router,
    activities.router,
]
