namespace DeviceGovernancePlatform.Server.Models;

/// <summary>Describes a compliance rule and its current results.</summary>
public sealed record ComplianceRuleDto(
    string Id,
    string Name,
    string WhatItChecks,
    string Seriousness,
    string Limit,
    bool Enabled,
    int DevicesFailing);

/// <summary>Compliance policy details and the latest check time for a workspace.</summary>
public sealed record CompliancePolicyDto(
    string PolicyVersion,
    DateTimeOffset LastChangedAt,
    DateTimeOffset? LastCheckedAt,
    IReadOnlyList<ComplianceRuleDto> Rules);
