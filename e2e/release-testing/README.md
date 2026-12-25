# Isolated Synkronus Release Testing

Tools for creating, managing, seeding and validating isolated Synkronus release-test environments.

## Requirements

- Python 3
- Podman and podman-compose
- Access to required container images
- Two available localhost ports

## 1. Configure independent environments

    python3 e2e/release-testing/configure.py --run-id release-a --port 18155 --channel baseline --output /path/to/release-a
    python3 e2e/release-testing/configure.py --run-id release-b --port 18156 --channel baseline --output /path/to/release-b

## 2. Start the environments

    podman-compose --env-file /path/to/release-a/run.env -p ode-release-release-a -f e2e/release-testing/compose.yml up -d
    podman-compose --env-file /path/to/release-b/run.env -p ode-release-release-b -f e2e/release-testing/compose.yml up -d

Each environment has independent PostgreSQL and application-data volumes.

## 3. Inspect and verify

    python3 e2e/release-testing/manage.py --run-dir /path/to/release-a status
    python3 e2e/release-testing/manage.py --run-dir /path/to/release-a verify

## 4. Seed synthetic data

Prepare a validated fixture directory containing sample.json and its originals directory.

    python3 e2e/release-testing/seed.py --run-dir /path/to/release-a --fixture /path/to/fixture --profile A --generation 1 --confirm-run release-a
    python3 e2e/release-testing/seed.py --run-dir /path/to/release-b --fixture /path/to/fixture --profile B --generation 1 --confirm-run release-b

## 5. Rehearse a protected reset

    python3 e2e/release-testing/reset.py --target /path/to/release-a --control /path/to/release-b --fixture /path/to/fixture --generation 1 --confirm-run release-a

The reset procedure verifies environment identities, records the original state, requires explicit confirmation, journals the attempt, checks the empty repository, restores synthetic data and verifies that the control environment remains unchanged.

Ambiguous reset outcomes must be investigated. Never automatically retry a destructive reset.

## 6. Run regression tests

    PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s e2e/release-testing -p "test_*.py" -v

## Security and limitations

- Use synthetic data only.
- Keep credentials and private run configurations outside Git.
- Never run destructive rehearsals against production.
- Do not delete reset journals to bypass safety checks.
- Local container tests do not replace physical-device acceptance.
- Test candidate images separately from baseline images.
