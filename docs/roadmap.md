# Momentum reliability roadmap

[Home](../README.md) · [Operations](public-deployment.md) · [Restore drills](recovery.md)

## Implemented

* [Cloud service health](monitoring.md), operational counters, incident history and missed backup checks.

* Daily encrypted Cloud snapshots, offline restore checks and separate Personal exit backups.
* Dependency checks, native library verification at packaging and regression tests for account isolation.
* Admin GPU controls, usage and latency readings, optional signed outbound Windows inference and failure handling.
* Interrupted workout checkpoints. Resume from the last saved stage. Time away is excluded. Unsaved seconds can be lost.
* Chrome checks for journal reading space, revision recovery, responsive dialogs, reloads and Cloud account boundaries using synthetic data.
* GitHub Actions on both branches. A version tag starting with v triggers Windows packaging and a draft release after checks. Publishing and Cloud deployment remain separate.
* Coaching clarification for ambiguous choices. A rep increase needs two comparable easy sessions, a recent result within 14 days and a matching planned load.

## Next validation

1. Rehearse Cloud cutover in a fresh staging environment, including post-snapshot deletions and key replacement. Rehearse offsite recovery and test live notification channels after provisioning.
2. Evaluate a dedicated isolated GPU host. Test revoked credentials and host sleep during active requests.
3. Exercise the tagged release process, code signing and rollback. Keep native checks mandatory.
4. Test real Android backgrounding and installation, and expand natural conversation evaluations using local inference.
