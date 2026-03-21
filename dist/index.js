"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const core = __importStar(require("@actions/core"));
const github = __importStar(require("@actions/github"));
const grouping_1 = require("./grouping");
async function run() {
    try {
        const token = core.getInput('token', { required: true });
        const tagPrefix = core.getInput('tag-prefix') || 'v';
        const draft = core.getInput('draft') !== 'false';
        const octokit = github.getOctokit(token);
        const { owner, repo } = github.context.repo;
        // Get latest release tag
        let sinceDate;
        try {
            const { data: latestRelease } = await octokit.rest.repos.getLatestRelease({ owner, repo });
            sinceDate = latestRelease.created_at;
            core.info(`Found latest release: ${latestRelease.tag_name}`);
        }
        catch {
            core.info('No existing release found — collecting all merged PRs');
        }
        // Get merged PRs
        const { data: pulls } = await octokit.rest.pulls.list({
            owner, repo, state: 'closed', per_page: 100, sort: 'updated', direction: 'desc'
        });
        const merged = pulls
            .filter(pr => pr.merged_at && (!sinceDate || new Date(pr.merged_at) > new Date(sinceDate)))
            .map(pr => ({
            number: pr.number,
            title: pr.title,
            labels: pr.labels.map(l => l.name || ''),
            url: pr.html_url,
        }));
        core.info(`Found ${merged.length} merged PRs`);
        const groups = (0, grouping_1.groupPRs)(merged);
        const nextVersion = `${tagPrefix}next`;
        const notes = (0, grouping_1.renderReleaseNotes)(groups, nextVersion);
        core.info('Release notes:\n' + notes);
        // Create draft release
        await octokit.rest.repos.createRelease({
            owner, repo,
            tag_name: nextVersion,
            name: `Release ${nextVersion}`,
            body: notes,
            draft,
        });
        core.info('Draft release created');
        core.setOutput('release-notes', notes);
    }
    catch (error) {
        core.setFailed(error.message);
    }
}
run();
