// codeSplitter's typed client (#3804): each call is an Effect whose failure type names the ways that operation
// can fail, so a caller handles BranchProtected or Conflicts on purpose instead of reading a status and a sentence.
//
//   const cs = codesplitter({ url: "https://<site>", token: "cst_…" });
//   cs.call("merge_branch", { owner, repo, branch, body: {} }).pipe(
//     Effect.catchTag("Conflicts", (e) => settle(e.reply)),
//     Effect.catchTag("ChecksHold", () => waitForChecks()),
//   )
//
// The server sends `{error, tag}` (env.ts fail); which tags an operation declares is openapi.ts OP_ERRORS, and
// each is its own class here. Route files move onto tags one at a time: an operation that declares none fails with
// the common ones only. Transient (a 5xx or the network) is the only one retried. It runs outside the Worker: the
// Worker sends tags and never imports effect (EFFECT.md ruling 9).

import { Effect, Schedule, Schema } from "effect";
import { OP_ERRORS, TOKEN_CANT_DO, type ErrorTag, type OpWithErrors } from "./src/openapi.ts";
import { tool, toRequest } from "./src/mcp.ts";
import { check } from "@rustybuns/util/guard";
import { FailureBody } from "./src/failed.ts";
import type { ToolArgs } from "./src/mcp-tools.ts";

// A named failure's fields: the server's sentence, its status, and the whole reply (conflicts, files, hash), unchecked.
const named = { message: Schema.String, status: Schema.Number, reply: Schema.Unknown };
export class BadInput extends Schema.TaggedError<BadInput>()("BadInput", named) {}
export class BadBranchName extends Schema.TaggedError<BadBranchName>()("BadBranchName", named) {}
export class NoHarness extends Schema.TaggedError<NoHarness>()("NoHarness", named) {}
export class TextOnlyMainOrBranch extends Schema.TaggedError<TextOnlyMainOrBranch>()("TextOnlyMainOrBranch", named) {}
export class NoWriteAccess extends Schema.TaggedError<NoWriteAccess>()("NoWriteAccess", named) {}
export class OwnerOnly extends Schema.TaggedError<OwnerOnly>()("OwnerOnly", named) {}
export class PersonOnly extends Schema.TaggedError<PersonOnly>()("PersonOnly", named) {}
export class BranchProtected extends Schema.TaggedError<BranchProtected>()("BranchProtected", named) {}
export class AgentRunBatch extends Schema.TaggedError<AgentRunBatch>()("AgentRunBatch", named) {}
export class RunBranchLocked extends Schema.TaggedError<RunBranchLocked>()("RunBranchLocked", named) {}
export class AuthorCantSay extends Schema.TaggedError<AuthorCantSay>()("AuthorCantSay", named) {}
export class AdminsOnly extends Schema.TaggedError<AdminsOnly>()("AdminsOnly", named) {}
export class PolicyFile extends Schema.TaggedError<PolicyFile>()("PolicyFile", named) {}
export class NoSuchBranch extends Schema.TaggedError<NoSuchBranch>()("NoSuchBranch", named) {}
export class NoSuchFile extends Schema.TaggedError<NoSuchFile>()("NoSuchFile", named) {}
export class NoSuchChange extends Schema.TaggedError<NoSuchChange>()("NoSuchChange", named) {}
export class NoSuchConflict extends Schema.TaggedError<NoSuchConflict>()("NoSuchConflict", named) {}
export class NoSuchHook extends Schema.TaggedError<NoSuchHook>()("NoSuchHook", named) {}
export class BranchExists extends Schema.TaggedError<BranchExists>()("BranchExists", named) {}
export class FileExists extends Schema.TaggedError<FileExists>()("FileExists", named) {}
export class BranchClosed extends Schema.TaggedError<BranchClosed>()("BranchClosed", named) {}
export class BranchMoved extends Schema.TaggedError<BranchMoved>()("BranchMoved", named) {}
export class Stacked extends Schema.TaggedError<Stacked>()("Stacked", named) {}
export class StrandedFork extends Schema.TaggedError<StrandedFork>()("StrandedFork", named) {}
export class BuildFiles extends Schema.TaggedError<BuildFiles>()("BuildFiles", named) {}
export class ChecksHold extends Schema.TaggedError<ChecksHold>()("ChecksHold", named) {}
export class BinaryMoved extends Schema.TaggedError<BinaryMoved>()("BinaryMoved", named) {}
export class FolderClash extends Schema.TaggedError<FolderClash>()("FolderClash", named) {}
export class Conflicts extends Schema.TaggedError<Conflicts>()("Conflicts", named) {}
export class MergeBroken extends Schema.TaggedError<MergeBroken>()("MergeBroken", named) {}
export class TestsFail extends Schema.TaggedError<TestsFail>()("TestsFail", named) {}
export class HookHold extends Schema.TaggedError<HookHold>()("HookHold", named) {}
export class HookOff extends Schema.TaggedError<HookOff>()("HookOff", named) {}
export class NothingToMerge extends Schema.TaggedError<NothingToMerge>()("NothingToMerge", named) {}
export class PipelineInvalid extends Schema.TaggedError<PipelineInvalid>()("PipelineInvalid", named) {}
export class BudgetSpent extends Schema.TaggedError<BudgetSpent>()("BudgetSpent", named) {}
export class AgentsUnavailable extends Schema.TaggedError<AgentsUnavailable>()("AgentsUnavailable", named) {}
export class AgentFailed extends Schema.TaggedError<AgentFailed>()("AgentFailed", named) {}
export class GitHubUnreachable extends Schema.TaggedError<GitHubUnreachable>()("GitHubUnreachable", named) {}
export class MainProtected extends Schema.TaggedError<MainProtected>()("MainProtected", named) {}
export class NotYourCollection extends Schema.TaggedError<NotYourCollection>()("NotYourCollection", named) {}
export class NoSuchRepo extends Schema.TaggedError<NoSuchRepo>()("NoSuchRepo", named) {}
export class NoSuchUser extends Schema.TaggedError<NoSuchUser>()("NoSuchUser", named) {}
export class NotInCrew extends Schema.TaggedError<NotInCrew>()("NotInCrew", named) {}
export class NoPushClash extends Schema.TaggedError<NoPushClash>()("NoPushClash", named) {}
export class NoSuchCollection extends Schema.TaggedError<NoSuchCollection>()("NoSuchCollection", named) {}
export class NoSuchRoute extends Schema.TaggedError<NoSuchRoute>()("NoSuchRoute", named) {}
export class NoGit extends Schema.TaggedError<NoGit>()("NoGit", named) {}
export class PushClash extends Schema.TaggedError<PushClash>()("PushClash", named) {}
export class HoldingLines extends Schema.TaggedError<HoldingLines>()("HoldingLines", named) {}
export class TooBig extends Schema.TaggedError<TooBig>()("TooBig", named) {}
export class BinaryFile extends Schema.TaggedError<BinaryFile>()("BinaryFile", named) {}
export class NoEuStorage extends Schema.TaggedError<NoEuStorage>()("NoEuStorage", named) {}
export class NoSuchRun extends Schema.TaggedError<NoSuchRun>()("NoSuchRun", named) {}
export class NotTheAgent extends Schema.TaggedError<NotTheAgent>()("NotTheAgent", named) {}
export class PathLocked extends Schema.TaggedError<PathLocked>()("PathLocked", named) {}
export class RunEnded extends Schema.TaggedError<RunEnded>()("RunEnded", named) {}
export class NotesFull extends Schema.TaggedError<NotesFull>()("NotesFull", named) {}
export class LinesChanged extends Schema.TaggedError<LinesChanged>()("LinesChanged", named) {}
export class NothingWaiting extends Schema.TaggedError<NothingWaiting>()("NothingWaiting", named) {}
export class AlreadyLanding extends Schema.TaggedError<AlreadyLanding>()("AlreadyLanding", named) {}
export class BatchHeld extends Schema.TaggedError<BatchHeld>()("BatchHeld", named) {}
export class UpstreamRefused extends Schema.TaggedError<UpstreamRefused>()("UpstreamRefused", named) {}
export class NotAMirror extends Schema.TaggedError<NotAMirror>()("NotAMirror", named) {}
export class NoUpstreamBranch extends Schema.TaggedError<NoUpstreamBranch>()("NoUpstreamBranch", named) {}
export class NoSuchTag extends Schema.TaggedError<NoSuchTag>()("NoSuchTag", named) {}
export class NoSuchFolder extends Schema.TaggedError<NoSuchFolder>()("NoSuchFolder", named) {}
export class FolderMirror extends Schema.TaggedError<FolderMirror>()("FolderMirror", named) {}
export class NotUpstream extends Schema.TaggedError<NotUpstream>()("NotUpstream", named) {}
export class PullOnly extends Schema.TaggedError<PullOnly>()("PullOnly", named) {}
export class PrivateLines extends Schema.TaggedError<PrivateLines>()("PrivateLines", named) {}
export class MirrorMain extends Schema.TaggedError<MirrorMain>()("MirrorMain", named) {}
export class UpstreamClash extends Schema.TaggedError<UpstreamClash>()("UpstreamClash", named) {}
export class UpstreamMoved extends Schema.TaggedError<UpstreamMoved>()("UpstreamMoved", named) {}
export class TagExists extends Schema.TaggedError<TagExists>()("TagExists", named) {}
export class RepoExists extends Schema.TaggedError<RepoExists>()("RepoExists", named) {}
export class AlreadyMirror extends Schema.TaggedError<AlreadyMirror>()("AlreadyMirror", named) {}
export class NotAFork extends Schema.TaggedError<NotAFork>()("NotAFork", named) {}
export class NoSyncBase extends Schema.TaggedError<NoSyncBase>()("NoSyncBase", named) {}
export class CrewCopy extends Schema.TaggedError<CrewCopy>()("CrewCopy", named) {}
export class NothingCommitted extends Schema.TaggedError<NothingCommitted>()("NothingCommitted", named) {}
export class CommitsAhead extends Schema.TaggedError<CommitsAhead>()("CommitsAhead", named) {}
export class GitUnavailable extends Schema.TaggedError<GitUnavailable>()("GitUnavailable", named) {}
export class TooManyInvites extends Schema.TaggedError<TooManyInvites>()("TooManyInvites", named) {}
export class NotYourInvite extends Schema.TaggedError<NotYourInvite>()("NotYourInvite", named) {}
export class NoSuchInvite extends Schema.TaggedError<NoSuchInvite>()("NoSuchInvite", named) {}
export class AlreadyInCrew extends Schema.TaggedError<AlreadyInCrew>()("AlreadyInCrew", named) {}
export class InviteUsed extends Schema.TaggedError<InviteUsed>()("InviteUsed", named) {}
export class InviteExpired extends Schema.TaggedError<InviteExpired>()("InviteExpired", named) {}
export class PageSandboxOnly extends Schema.TaggedError<PageSandboxOnly>()("PageSandboxOnly", named) {}
export class NoPageRepo extends Schema.TaggedError<NoPageRepo>()("NoPageRepo", named) {}
export class AssetsFull extends Schema.TaggedError<AssetsFull>()("AssetsFull", named) {}
export class NotPageText extends Schema.TaggedError<NotPageText>()("NotPageText", named) {}
export class NoAssetStore extends Schema.TaggedError<NoAssetStore>()("NoAssetStore", named) {}
export class SignInFirst extends Schema.TaggedError<SignInFirst>()("SignInFirst", named) {}
export class BadHookToken extends Schema.TaggedError<BadHookToken>()("BadHookToken", named) {}
export class NoSuchFloor extends Schema.TaggedError<NoSuchFloor>()("NoSuchFloor", named) {}
export class NoSuchBeam extends Schema.TaggedError<NoSuchBeam>()("NoSuchBeam", named) {}
export class NotYourBeam extends Schema.TaggedError<NotYourBeam>()("NotYourBeam", named) {}
export class NoSharedHistory extends Schema.TaggedError<NoSharedHistory>()("NoSharedHistory", named) {}
export class NothingToBeam extends Schema.TaggedError<NothingToBeam>()("NothingToBeam", named) {}
export class StaleCopy extends Schema.TaggedError<StaleCopy>()("StaleCopy", named) {}
export class AllNoise extends Schema.TaggedError<AllNoise>()("AllNoise", named) {}
export class NoUpstream extends Schema.TaggedError<NoUpstream>()("NoUpstream", named) {}
export class BeamClash extends Schema.TaggedError<BeamClash>()("BeamClash", named) {}
export class PathIsFolder extends Schema.TaggedError<PathIsFolder>()("PathIsFolder", named) {}
export class BytesMissing extends Schema.TaggedError<BytesMissing>()("BytesMissing", named) {}
export class BeamGone extends Schema.TaggedError<BeamGone>()("BeamGone", named) {}
export class NotYourGitHub extends Schema.TaggedError<NotYourGitHub>()("NotYourGitHub", named) {}
export class NotOnGitHub extends Schema.TaggedError<NotOnGitHub>()("NotOnGitHub", named) {}
export class PrivateOnGitHub extends Schema.TaggedError<PrivateOnGitHub>()("PrivateOnGitHub", named) {}
export class NoSuchJob extends Schema.TaggedError<NoSuchJob>()("NoSuchJob", named) {}
export class HandleTaken extends Schema.TaggedError<HandleTaken>()("HandleTaken", named) {}
export class HasHandle extends Schema.TaggedError<HasHandle>()("HasHandle", named) {}
export class SignInOff extends Schema.TaggedError<SignInOff>()("SignInOff", named) {}
export class TooManyTokens extends Schema.TaggedError<TooManyTokens>()("TooManyTokens", named) {}
export class NoSuchToken extends Schema.TaggedError<NoSuchToken>()("NoSuchToken", named) {}
export class NoSuchLevel extends Schema.TaggedError<NoSuchLevel>()("NoSuchLevel", named) {}
export class NoSuchWorktree extends Schema.TaggedError<NoSuchWorktree>()("NoSuchWorktree", named) {}
export class NoSuchCommit extends Schema.TaggedError<NoSuchCommit>()("NoSuchCommit", named) {}
export class LevelNotDug extends Schema.TaggedError<LevelNotDug>()("LevelNotDug", named) {}
export class LevelTooBig extends Schema.TaggedError<LevelTooBig>()("LevelTooBig", named) {}
export class MainMoves extends Schema.TaggedError<MainMoves>()("MainMoves", named) {}
export class WorktreeExists extends Schema.TaggedError<WorktreeExists>()("WorktreeExists", named) {}
export class WorktreeFailed extends Schema.TaggedError<WorktreeFailed>()("WorktreeFailed", named) {}
export class NoArtifacts extends Schema.TaggedError<NoArtifacts>()("NoArtifacts", named) {}
export class NoSecretsKey extends Schema.TaggedError<NoSecretsKey>()("NoSecretsKey", named) {}
export class NotYourShare extends Schema.TaggedError<NotYourShare>()("NotYourShare", named) {}
export class NotAGitHubFork extends Schema.TaggedError<NotAGitHubFork>()("NotAGitHubFork", named) {}
export class ForkBaseGone extends Schema.TaggedError<ForkBaseGone>()("ForkBaseGone", named) {}
export class NoSuchCut extends Schema.TaggedError<NoSuchCut>()("NoSuchCut", named) {}
export class NoSuchShare extends Schema.TaggedError<NoSuchShare>()("NoSuchShare", named) {}
export class NoSuchProvider extends Schema.TaggedError<NoSuchProvider>()("NoSuchProvider", named) {}
export class TryRunning extends Schema.TaggedError<TryRunning>()("TryRunning", named) {}
export class TagRefused extends Schema.TaggedError<TagRefused>()("TagRefused", named) {}
export class StillCopying extends Schema.TaggedError<StillCopying>()("StillCopying", named) {}
export class CopyFailed extends Schema.TaggedError<CopyFailed>()("CopyFailed", named) {}
export class NothingNew extends Schema.TaggedError<NothingNew>()("NothingNew", named) {}
export class PickClash extends Schema.TaggedError<PickClash>()("PickClash", named) {}
export class NothingToPick extends Schema.TaggedError<NothingToPick>()("NothingToPick", named) {}
export class DigestRunning extends Schema.TaggedError<DigestRunning>()("DigestRunning", named) {}
export class CommitTooBig extends Schema.TaggedError<CommitTooBig>()("CommitTooBig", named) {}
export class UpstreamTooBig extends Schema.TaggedError<UpstreamTooBig>()("UpstreamTooBig", named) {}
export class GitHubRateLimit extends Schema.TaggedError<GitHubRateLimit>()("GitHubRateLimit", named) {}
export class DesktopOnly extends Schema.TaggedError<DesktopOnly>()("DesktopOnly", named) {}
export class NoDeployKey extends Schema.TaggedError<NoDeployKey>()("NoDeployKey", named) {}
export class RunnerOnly extends Schema.TaggedError<RunnerOnly>()("RunnerOnly", named) {}
export class NoHostedDeploys extends Schema.TaggedError<NoHostedDeploys>()("NoHostedDeploys", named) {}
export class NoSuchCheck extends Schema.TaggedError<NoSuchCheck>()("NoSuchCheck", named) {}
export class NoSuchTrim extends Schema.TaggedError<NoSuchTrim>()("NoSuchTrim", named) {}
export class DexterOff extends Schema.TaggedError<DexterOff>()("DexterOff", named) {}
export class TrimStale extends Schema.TaggedError<TrimStale>()("TrimStale", named) {}
export class NotYourClaim extends Schema.TaggedError<NotYourClaim>()("NotYourClaim", named) {}
export class TakeTurns extends Schema.TaggedError<TakeTurns>()("TakeTurns", named) {}
export class LinesHeld extends Schema.TaggedError<LinesHeld>()("LinesHeld", named) {}
export class LinesQueued extends Schema.TaggedError<LinesQueued>()("LinesQueued", named) {}
export class LeftLine extends Schema.TaggedError<LeftLine>()("LeftLine", named) {}
export class GitHubRun extends Schema.TaggedError<GitHubRun>()("GitHubRun", named) {}
export class CheckTaken extends Schema.TaggedError<CheckTaken>()("CheckTaken", named) {}
export class CheckDone extends Schema.TaggedError<CheckDone>()("CheckDone", named) {}
export class DeployRunning extends Schema.TaggedError<DeployRunning>()("DeployRunning", named) {}
export class DiffCutShort extends Schema.TaggedError<DiffCutShort>()("DiffCutShort", named) {}
export class DeployWaits extends Schema.TaggedError<DeployWaits>()("DeployWaits", named) {}
export class PlanStale extends Schema.TaggedError<PlanStale>()("PlanStale", named) {}
export class HistoryTrimmed extends Schema.TaggedError<HistoryTrimmed>()("HistoryTrimmed", named) {}
export class TooManyWebhooks extends Schema.TaggedError<TooManyWebhooks>()("TooManyWebhooks", named) {}
export class TooManyWatched extends Schema.TaggedError<TooManyWatched>()("TooManyWatched", named) {}
export class TooManyCiTokens extends Schema.TaggedError<TooManyCiTokens>()("TooManyCiTokens", named) {}
export class FollowToVisit extends Schema.TaggedError<FollowToVisit>()("FollowToVisit", named) {}
export class CrossSite extends Schema.TaggedError<CrossSite>()("CrossSite", named) {}
export class BotCheck extends Schema.TaggedError<BotCheck>()("BotCheck", named) {}
export class NoSuchWebhook extends Schema.TaggedError<NoSuchWebhook>()("NoSuchWebhook", named) {}
export class NoSuchDelivery extends Schema.TaggedError<NoSuchDelivery>()("NoSuchDelivery", named) {}
export class NoSuchCar extends Schema.TaggedError<NoSuchCar>()("NoSuchCar", named) {}
export class NoDeletedHandle extends Schema.TaggedError<NoDeletedHandle>()("NoDeletedHandle", named) {}
export class NoPublicCity extends Schema.TaggedError<NoPublicCity>()("NoPublicCity", named) {}
export class NoSuchProgram extends Schema.TaggedError<NoSuchProgram>()("NoSuchProgram", named) {}
export class NoSuchSshKey extends Schema.TaggedError<NoSuchSshKey>()("NoSuchSshKey", named) {}
export class NoSuchGrant extends Schema.TaggedError<NoSuchGrant>()("NoSuchGrant", named) {}
export class NoSuchBoardRow extends Schema.TaggedError<NoSuchBoardRow>()("NoSuchBoardRow", named) {}
export class NoSuchFollow extends Schema.TaggedError<NoSuchFollow>()("NoSuchFollow", named) {}
export class NoSuchOldGit extends Schema.TaggedError<NoSuchOldGit>()("NoSuchOldGit", named) {}
export class NoPulse extends Schema.TaggedError<NoPulse>()("NoPulse", named) {}
export class WrongMethod extends Schema.TaggedError<WrongMethod>()("WrongMethod", named) {}
export class DoctorRunning extends Schema.TaggedError<DoctorRunning>()("DoctorRunning", named) {}
export class RoomFull extends Schema.TaggedError<RoomFull>()("RoomFull", named) {}
export class ChecksElsewhere extends Schema.TaggedError<ChecksElsewhere>()("ChecksElsewhere", named) {}
export class CarUnsettled extends Schema.TaggedError<CarUnsettled>()("CarUnsettled", named) {}
export class NoReleaseLanes extends Schema.TaggedError<NoReleaseLanes>()("NoReleaseLanes", named) {}
export class TooManyPrograms extends Schema.TaggedError<TooManyPrograms>()("TooManyPrograms", named) {}
export class SshKeyTaken extends Schema.TaggedError<SshKeyTaken>()("SshKeyTaken", named) {}
export class TooManySshKeys extends Schema.TaggedError<TooManySshKeys>()("TooManySshKeys", named) {}
export class ChartsOff extends Schema.TaggedError<ChartsOff>()("ChartsOff", named) {}
export class NoVectorIndex extends Schema.TaggedError<NoVectorIndex>()("NoVectorIndex", named) {}
export class NoArtifactsNext extends Schema.TaggedError<NoArtifactsNext>()("NoArtifactsNext", named) {}
export class SocketOnly extends Schema.TaggedError<SocketOnly>()("SocketOnly", named) {}

type Named = { message: string; status: number; reply: unknown };
/** One class per tag the server sends: a tag added to ERRORS without one here won't compile. */
export const NAMED = {
  BadInput, BadBranchName, NoHarness, TextOnlyMainOrBranch, NoWriteAccess, OwnerOnly, PersonOnly, BranchProtected, AgentRunBatch,
  RunBranchLocked, AuthorCantSay, AdminsOnly, PolicyFile, NoSuchBranch, NoSuchFile, NoSuchChange, NoSuchConflict, NoSuchHook,
  BranchExists, FileExists, BranchClosed, BranchMoved, Stacked, StrandedFork, BuildFiles, ChecksHold, BinaryMoved, FolderClash, Conflicts,
  MergeBroken, TestsFail, HookHold, HookOff, NothingToMerge, PipelineInvalid, BudgetSpent, AgentsUnavailable, AgentFailed, GitHubUnreachable,
  MainProtected, NotYourCollection, NoSuchRepo, NoSuchUser, NotInCrew, NoPushClash, NoSuchCollection, NoSuchRoute, NoGit, PushClash,
  HoldingLines, TooBig, BinaryFile, NoEuStorage,
  NoSuchRun, NotTheAgent, PathLocked, RunEnded, NotesFull, NothingWaiting, LinesChanged, AlreadyLanding, BatchHeld,
  UpstreamRefused, NotAMirror, NoUpstreamBranch, NoSuchTag, NoSuchFolder, FolderMirror, NotUpstream, PullOnly, PrivateLines, MirrorMain,
  UpstreamClash, UpstreamMoved, TagExists, RepoExists, AlreadyMirror, NotAFork, NoSyncBase, CrewCopy, NothingCommitted, CommitsAhead, GitUnavailable,
  TooManyInvites, NotYourInvite, NoSuchInvite, AlreadyInCrew, InviteUsed, InviteExpired,
  PageSandboxOnly, NoPageRepo, AssetsFull, NotPageText, NoAssetStore,
  SignInFirst, NoSuchBeam, NotYourBeam, NoSharedHistory, NothingToBeam, StaleCopy, AllNoise, NoUpstream, BeamClash, PathIsFolder, BytesMissing, BeamGone,
  NotYourGitHub, NotOnGitHub, PrivateOnGitHub,
  NoSuchJob,
  BadHookToken, NoSuchFloor,
  HandleTaken, HasHandle, SignInOff,
  TooManyTokens, NoSuchToken,
  DesktopOnly, NoDeployKey, RunnerOnly, NoHostedDeploys, NoSuchCheck, NoSuchTrim, DexterOff, TrimStale, NotYourClaim, TakeTurns, LinesHeld, LinesQueued, LeftLine, GitHubRun, CheckTaken, CheckDone, DeployRunning, DiffCutShort, DeployWaits, PlanStale, HistoryTrimmed,
  NoSuchLevel, LevelNotDug, LevelTooBig, NoArtifacts, NoSuchWorktree, NoSuchCommit, MainMoves, WorktreeExists, WorktreeFailed,
  NoSecretsKey, NotYourShare, NotAGitHubFork, ForkBaseGone, NoSuchCut, NoSuchShare, NoSuchProvider, TryRunning, TagRefused, StillCopying, CopyFailed, NothingNew, PickClash, NothingToPick, DigestRunning, CommitTooBig, UpstreamTooBig, GitHubRateLimit,
  TooManyWebhooks, TooManyWatched, TooManyCiTokens, FollowToVisit, CrossSite, BotCheck, NoSuchWebhook, NoSuchDelivery, NoSuchCar, NoDeletedHandle, NoPublicCity, NoSuchProgram, NoSuchSshKey, NoSuchGrant, NoSuchBoardRow, NoSuchFollow, NoSuchOldGit, NoPulse, WrongMethod, DoctorRunning, RoomFull, ChecksElsewhere, CarUnsettled, NoReleaseLanes, TooManyPrograms, SshKeyTaken, TooManySshKeys, ChartsOff, NoVectorIndex, NoArtifactsNext, SocketOnly,
} satisfies { [K in ErrorTag]: new (a: Named) => { readonly _tag: K } };

// What any call can meet, whatever the operation: they come from before a route answers, or from no answer at all.
/** No token, or it's expired or revoked. */
export class Unauthorized extends Schema.TaggedError<Unauthorized>()("Unauthorized", { message: Schema.String }) {}
/**
 * A good token that can't do this (openapi.ts TOKEN_CANT_DO): read-only, held to another repo, not admin scope, or a
 * route a token never reaches (cookie-only, a live socket). `scope` is the one it would take ("write" or "admin"),
 * from `www-authenticate`; none when no token would do and only signing in on the site does.
 */
export class TokenCantDo extends Schema.TaggedError<TokenCantDo>()("TokenCantDo", { message: Schema.String, scope: Schema.optional(Schema.Literals(["write", "admin"])) }) {}
/** Over a rate limit: try again in `retryAfter` seconds. */
export class RateLimited extends Schema.TaggedError<RateLimited>()("RateLimited", { message: Schema.String, retryAfter: Schema.Number }) {}
/** A 5xx with no tag, or the network: worth a retry, and the only one retried. */
export class Transient extends Schema.TaggedError<Transient>()("Transient", { message: Schema.String, status: Schema.Number }) {}
/** The call never went: no operation by that id, or a required argument is missing. */
export class BadArgs extends Schema.TaggedError<BadArgs>()("BadArgs", { message: Schema.String }) {}
/** Any other failure: an untagged 4xx from a route not moved onto tags yet, or a tag the operation doesn't declare (a server bug). */
export class Unexpected extends Schema.TaggedError<Unexpected>()("Unexpected", { message: Schema.String, status: Schema.Number, reply: Schema.Unknown }) {}

type Common = BadArgs | Unauthorized | TokenCantDo | RateLimited | Transient | Unexpected;
/** How operation `Id` can fail: its declared tags' classes, plus the common ones. */
export type Failure<Id extends string> = (Id extends OpWithErrors ? InstanceType<(typeof NAMED)[(typeof OP_ERRORS)[Id][number]]> : never) | Common;

const declares = (id: string, tag: string): tag is ErrorTag => id in OP_ERRORS && (OP_ERRORS[id as OpWithErrors] as readonly string[]).includes(tag);

/** A failed reply, as operation `id`'s error. Plain, so a test can hand it any reply. */
export function failure<Id extends string>(id: Id, status: number, reply: unknown, retryAfter?: string | null, authenticate?: string | null): Failure<Id> {
  const body = check(FailureBody, reply) ?? {};
  const message = body.error ?? body.message ?? `${id} didn't go through, and the server didn't say why`;
  if (typeof body.tag === "string" && declares(id, body.tag)) return new NAMED[body.tag]({ message, status, reply }) as Failure<Id>;
  if (status === 401) return new Unauthorized({ message });
  if (status === 403 && body.tag === TOKEN_CANT_DO) {
    const scope = /scope="(write|admin)"/.exec(authenticate ?? "")?.[1];
    return new TokenCantDo({ message, ...(scope === "write" || scope === "admin" ? { scope } : {}) });
  }
  if (status === 429 && typeof body.tag !== "string") return new RateLimited({ message, retryAfter: Number(retryAfter ?? body.retryAfter) || 60 });
  if (status >= 500 && typeof body.tag !== "string") return new Transient({ message, status });
  return new Unexpected({ message: typeof body.tag === "string" ? `${id} answered ${body.tag}, which it doesn't declare: ${message}` : message, status, reply });
}

export interface Options {
  url: string;
  token?: string;
  /** Sent with every call, beside the token (a user agent, the desktop's launch cookie). */
  headers?: Record<string, string>;
  /** Stands in for fetch (a test's local server). */
  send?: (req: Request) => Promise<Response>;
  /** Tries for a Transient failure before it's handed back. */
  retries?: number;
}

const reply = (text: string): unknown => { try { return JSON.parse(text); } catch { return text || null; } };

/** A client for one site, as one token. */
export function codesplitter(o: Options) {
  const send = o.send ?? ((r: Request) => fetch(r));
  const headers: Record<string, string> = { ...o.headers, ...(o.token && { authorization: `Bearer ${o.token}` }) };
  const once = <Id extends string>(id: Id, args: ToolArgs): Effect.Effect<unknown, Failure<Id>> => {
    const t = tool(id);
    const req = t ? toRequest(t, args, o.url.replace(/\/$/, ""), headers) : `no operation ${id}`;
    if (typeof req === "string") return Effect.fail(new BadArgs({ message: req }));
    return Effect.tryPromise({ try: () => send(req), catch: (e) => new Transient({ message: String(e), status: 0 }) }).pipe(
      // JSON as JSON; a text reply (beam_patch) as its text.
      Effect.flatMap((res) => Effect.promise(async () => ({ res, body: reply(await res.text().catch(() => "")) }))),
      Effect.flatMap(({ res, body }) => res.ok ? Effect.succeed(body) : Effect.fail(failure(id, res.status, body, res.headers.get("retry-after"), res.headers.get("www-authenticate")))),
    );
  };
  return {
    /** Operation `id` (an operationId, as `codesplitter tools` lists them), its path, query and `body` args by name. */
    call: <Id extends string>(id: Id, args: ToolArgs = {}): Effect.Effect<unknown, Failure<Id>> =>
      once(id, args).pipe(Effect.retry({ while: (e) => e._tag === "Transient", schedule: Schedule.exponential("200 millis"), times: o.retries ?? 3 })),
  };
}

