#!/bin/sh
# Runs once, when the MariaDB volume is first initialized.
# Creates <db>_test so the test suite can optionally run against MariaDB.
mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" -e "
  CREATE DATABASE IF NOT EXISTS \`${MARIADB_DATABASE}_test\`;
  GRANT ALL PRIVILEGES ON \`${MARIADB_DATABASE}_test\`.* TO '${MARIADB_USER}'@'%';"
