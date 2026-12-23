from alembic import context

from handcast_api.db import Base

# Always run through handcast_api.migrate, which supplies a locked connection.
context.configure(
    connection=context.config.attributes["connection"],
    target_metadata=Base.metadata,
)
context.run_migrations()
