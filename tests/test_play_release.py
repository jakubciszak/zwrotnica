import hashlib
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "scripts"))
from play_release import APP, TRACK, UPLOAD, IN_REVIEW, PUBLISHED, ReleaseError, metadata, publish, state_for, validate_preflight

DATA = b"synthetic bundle"
DIGEST = hashlib.sha256(DATA).hexdigest()
NOTES = [{"language":"pl","text":"Nowa wersja"}, {"language":"en-US","text":"New version"}]

def summary(code, state=PUBLISHED):
    return {"track": TRACK, "activeArtifacts": [{"versionCode": code}], "releaseLifecycleState": state}

class FakePlay:
    def __init__(self):
        self.summaries = [summary(41)]
        self.track = {"track": TRACK, "releases": [{"versionCodes":["41"], "status":"completed"}]}
        self.bundles = []
        self.uploaded = {"versionCode":42,"sha256":DIGEST}
        self.calls = []
        self.fail_commit = False
        self.committed = False
    def lifecycle(self):
        return [summary(42, IN_REVIEW)] if self.committed else self.summaries
    def request(self, method, path, payload=None, binary=None):
        self.calls.append((method,path,payload,binary))
        if path == APP + "/edits" and method == "POST": return {"id":"edit-1"}
        if path.endswith("/tracks/alpha") and method == "GET": return self.track
        if path.endswith("/bundles") and method == "GET": return {"bundles": self.bundles}
        if path.endswith("/bundles?uploadType=media") and method == "POST":
            self.assert_same_bundle(binary)
            return self.uploaded
        if path.endswith("/tracks/alpha") and method == "PUT": return payload
        if path.endswith(":validate"): return {}
        if ":commit?" in path:
            if self.fail_commit: raise ReleaseError("review already pending")
            self.committed = True
            return {}
        if method == "DELETE": return {}
        raise AssertionError((method,path))
    def assert_same_bundle(self, binary):
        assert binary == DATA

class PlayReleaseTest(unittest.TestCase):
    def test_metadata_matches_android_manifest(self):
        version, code, notes = metadata()
        self.assertRegex(version, r"^\d+\.\d+\.\d+$")
        self.assertGreaterEqual(code,42)
        self.assertEqual(["pl","en-US"],[n["language"] for n in notes])

    def test_alpha_only_validate_then_commit_without_canceling_other_review(self):
        fake = FakePlay()
        self.assertEqual(IN_REVIEW,publish(fake,"0.9.11",42,NOTES,DATA))
        expected = [("POST",APP+"/edits"),("GET",APP+"/edits/edit-1/tracks/alpha"),
                    ("GET",APP+"/edits/edit-1/bundles"),("POST",UPLOAD+"/edits/edit-1/bundles?uploadType=media"),
                    ("PUT",APP+"/edits/edit-1/tracks/alpha"),("POST",APP+"/edits/edit-1:validate"),
                    ("POST",APP+"/edits/edit-1:commit?changesInReviewBehavior=ERROR_IF_IN_REVIEW")]
        self.assertEqual(expected,[(m,p) for m,p,_,_ in fake.calls])
        release = fake.calls[4][2]["releases"][0]
        self.assertEqual({"name":"0.9.11","versionCodes":["42"],"status":"completed","releaseNotes":NOTES}, release)

    def test_no_write_when_existing_or_conflicting_review(self):
        for state in (PUBLISHED,IN_REVIEW):
            fake=FakePlay();fake.summaries=[summary(42,state)]
            self.assertEqual(state,publish(fake,"0.9.11",42,NOTES,DATA));self.assertEqual([],fake.calls)
        for state in (IN_REVIEW, "RELEASE_LIFECYCLE_STATE_DRAFT", "RELEASE_LIFECYCLE_STATE_NOT_APPROVED"):
            fake=FakePlay();fake.summaries=[summary(41,state)]
            with self.assertRaises(ReleaseError): publish(fake,"0.9.11",42,NOTES,DATA)
            self.assertEqual([],fake.calls)

    def test_downgrade_and_multiple_artifacts_blocked(self):
        with self.assertRaises(ReleaseError): validate_preflight([summary(43)],42)
        with self.assertRaises(ReleaseError): validate_preflight([summary(40),summary(41)],42)
        other=summary(42);other["track"]="production"
        with self.assertRaises(ReleaseError): state_for([other],42)
        fake=FakePlay();fake.track["releases"][0]["status"]="inProgress"
        with self.assertRaises(ReleaseError):publish(fake,"0.9.11",42,NOTES,DATA)
        self.assertEqual("DELETE",fake.calls[-1][0])
        self.assertFalse(any(":commit" in x[1] for x in fake.calls))

    def test_bundle_digest_mismatch_and_reuse(self):
        fake=FakePlay();fake.uploaded["sha256"]="wrong"
        with self.assertRaises(ReleaseError):publish(fake,"0.9.11",42,NOTES,DATA)
        self.assertEqual("DELETE",fake.calls[-1][0])
        self.assertFalse(any(":commit" in x[1] for x in fake.calls))
        fake=FakePlay();fake.bundles=[{"versionCode":42,"sha256":"wrong"}]
        with self.assertRaises(ReleaseError):publish(fake,"0.9.11",42,NOTES,DATA)
        self.assertFalse(any("uploadType" in x[1] for x in fake.calls))
        fake=FakePlay();fake.bundles=[{"versionCode":42,"sha256":DIGEST}]
        self.assertEqual(IN_REVIEW,publish(fake,"0.9.11",42,NOTES,DATA))
        self.assertFalse(any("uploadType" in x[1] for x in fake.calls))

    def test_commit_error_is_not_retried_or_deleted(self):
        fake=FakePlay();fake.fail_commit=True
        with self.assertRaises(ReleaseError):publish(fake,"0.9.11",42,NOTES,DATA)
        self.assertEqual(1,sum(":commit" in x[1] for x in fake.calls))
        self.assertFalse(any(x[0]=="DELETE" for x in fake.calls))

    def test_only_exact_unsent_43_may_be_replaced_by_44(self):
        pending = "RELEASE_LIFECYCLE_STATE_NOT_SENT_FOR_REVIEW"
        for summaries in ([summary(43, pending)], [summary(41), summary(43, pending)]):
            fake=FakePlay();fake.summaries=summaries
            fake.track["releases"][0].update(name="0.9.12", versionCodes=["43"])
            fake.uploaded={"versionCode":44,"sha256":DIGEST}
            fake.lifecycle=lambda: [summary(44,pending)] if fake.committed else summaries
            self.assertEqual(pending,publish(fake,"0.9.13",44,NOTES,DATA))
            self.assertEqual(1,sum(":commit?changesInReviewBehavior=ERROR_IF_IN_REVIEW&changesNotSentForReview=true" in p for _,p,_,_ in fake.calls))
            self.assertEqual(["44"],fake.calls[4][2]["releases"][0]["versionCodes"])
        cases=[([summary(43,IN_REVIEW)],"0.9.13",44),
               ([summary(43,"RELEASE_LIFECYCLE_STATE_DRAFT")],"0.9.13",44),
               ([summary(43,"RELEASE_LIFECYCLE_STATE_NOT_APPROVED")],"0.9.13",44),
               ([summary(43,pending)],"0.9.14",45),
               ([summary(42,pending)],"0.9.13",44),
               ([summary(41),summary(43,pending),summary(42)],"0.9.13",44),
               ([summary(43,pending),summary(43,pending)],"0.9.13",44)]
        for summaries,version,code in cases:
            fake=FakePlay();fake.summaries=summaries
            with self.assertRaises(ReleaseError):publish(fake,version,code,NOTES,DATA)
            self.assertEqual([],fake.calls)
        for name,codes in [("different",["43"]),("0.9.12",["41"]),("0.9.12",["41","43"])]:
            fake=FakePlay();fake.summaries=[summary(43,pending)]
            fake.track["releases"][0].update(name=name,versionCodes=codes)
            with self.assertRaises(ReleaseError):publish(fake,"0.9.13",44,NOTES,DATA)
            self.assertEqual("DELETE",fake.calls[-1][0]);self.assertFalse(any(":commit" in x[1] for x in fake.calls))

    def test_workflow_tag_only_signing_env_and_no_public_bundle(self):
        root=pathlib.Path(__file__).resolve().parents[1]
        release=(root/".github/workflows/android-release.yml").read_text()
        mobile=(root/".github/workflows/mobile.yml").read_text()
        self.assertIn("tags: ['android-v*']",release)
        self.assertNotIn("pull_request:",release)
        self.assertNotIn("workflow_dispatch:",release)
        self.assertIn("environment: android-signing",release)
        self.assertIn("needs: [verify-tag, ci, signing-rehearsal]",release)
        self.assertIn("uses: ./.github/workflows/pgs-pilot.yml",release)
        self.assertIn("create_credentials_file: false",release)
        self.assertNotIn("upload-artifact",release)
        self.assertNotIn("release-android:",mobile)
        self.assertIn("workflow_call:",mobile)

if __name__ == "__main__":
    unittest.main()
