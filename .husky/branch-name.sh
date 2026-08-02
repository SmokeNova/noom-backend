#!/bin/sh
#
# Enforces the branch naming convention:
#
#   <type>/<short-kebab-case-description>
#
# Types mirror the Conventional Commit types commitlint already enforces on
# messages, so a branch and its commits describe the same kind of change.
#
# `main`/`master`/`develop` pass through — this validates feature branches, it is
# not a push-protection rule.

set -e

# Empty on a detached HEAD (rebase, bisect, CI checkout): nothing to validate.
BRANCH="$(git symbolic-ref --short -q HEAD || true)"

if [ -z "$BRANCH" ]; then
  exit 0
fi

case "$BRANCH" in
  main | master | develop)
    exit 0
    ;;
esac

PATTERN='^(feat|fix|chore|docs|refactor|test|perf|build|ci|style|revert|hotfix)/[a-z0-9]+(-[a-z0-9]+)*$'

if printf '%s' "$BRANCH" | grep -Eq "$PATTERN"; then
  exit 0
fi

cat >&2 <<EOF

  x Branch name "$BRANCH" does not match the convention.

    Expected:  <type>/<short-kebab-case-description>
    Types:     feat, fix, chore, docs, refactor, test, perf, build, ci, style,
               revert, hotfix

    Examples:  feat/storage-governor
               fix/presigned-url-expiry
               chore/bump-nestjs

    Rename it with:  git branch -m <new-name>

EOF

exit 1
