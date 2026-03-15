export const calculateRiskScore = (inventory) => {
  let score = 0;
  const breakdown = [];

  if (inventory.overallClassification === 'sensitive') {
    score += 40;
    breakdown.push({
      factor: 'Data Classification',
      reason: 'Contains sensitive personal data',
      points: 40,
      maxPoints: 40,
      severity: 'critical'
    });
  } else if (inventory.overallClassification === 'pii') {
    score += 30;
    breakdown.push({
      factor: 'Data Classification',
      reason: 'Contains personally identifiable information',
      points: 30,
      maxPoints: 40,
      severity: 'high'
    });
  } else if (inventory.overallClassification === 'financial') {
    score += 20;
    breakdown.push({
      factor: 'Data Classification',
      reason: 'Contains financial data',
      points: 20,
      maxPoints: 40,
      severity: 'medium'
    });
  } else {
    breakdown.push({
      factor: 'Data Classification',
      reason: 'Non personal data only',
      points: 0,
      maxPoints: 40,
      severity: 'low'
    });
  }

  if (!inventory.encryptionEnabled) {
    score += 25;
    breakdown.push({
      factor: 'Encryption Status',
      reason: 'Data is not encrypted at rest',
      points: 25,
      maxPoints: 25,
      severity: 'critical',
      fix: 'Enable encryption immediately'
    });
  } else {
    breakdown.push({
      factor: 'Encryption Status',
      reason: 'Data is fully encrypted',
      points: 0,
      maxPoints: 25,
      severity: 'low',
      fix: null
    });
  }

  const coverage = inventory.consentCoveragePercent || 0;
  if (coverage < 50) {
    score += 20;
    breakdown.push({
      factor: 'Consent Coverage',
      reason: `Only ${coverage}% of users have given consent`,
      points: 20,
      maxPoints: 20,
      severity: 'critical',
      fix: 'Obtain consent from more users immediately'
    });
  } else if (coverage < 70) {
    score += 10;
    breakdown.push({
      factor: 'Consent Coverage',
      reason: `${coverage}% consent coverage needs improvement`,
      points: 10,
      maxPoints: 20,
      severity: 'medium',
      fix: 'Increase consent coverage above 70%'
    });
  } else {
    breakdown.push({
      factor: 'Consent Coverage',
      reason: `Good consent coverage at ${coverage}%`,
      points: 0,
      maxPoints: 20,
      severity: 'low',
      fix: null
    });
  }

  const accessLevel = inventory.accessControl || 'none';
  if (accessLevel === 'none') {
    score += 15;
    breakdown.push({
      factor: 'Access Control',
      reason: 'No access controls configured',
      points: 15,
      maxPoints: 15,
      severity: 'critical',
      fix: 'Apply role-based access controls'
    });
  } else if (accessLevel === 'basic') {
    score += 8;
    breakdown.push({
      factor: 'Access Control',
      reason: 'Basic department-level access only',
      points: 8,
      maxPoints: 15,
      severity: 'medium',
      fix: 'Apply stricter individual-level access controls'
    });
  } else {
    breakdown.push({
      factor: 'Access Control',
      reason: 'Strict access controls in place',
      points: 0,
      maxPoints: 15,
      severity: 'low',
      fix: null
    });
  }

  let status = 'compliant';
  let statusColor = 'green';
  if (score >= 81) {
    status = 'critical';
    statusColor = 'red';
  } else if (score >= 61) {
    status = 'high_risk';
    statusColor = 'orange';
  } else if (score >= 31) {
    status = 'medium_risk';
    statusColor = 'yellow';
  } else if (score > 0) {
    status = 'low_risk';
    statusColor = 'green';
  }

  return { score, breakdown, status, statusColor };
};

export const computeDatasetRisk = (dataset) => {
  const result = calculateRiskScore(dataset);
  const recommendations = result.breakdown
    .filter((row) => row.fix)
    .map((row) => row.fix);

  return {
    ...result,
    recommendations
  };
};

export const computeComplianceHealthScore = ({ pendingRequests, highRiskDatasets, totalDatasets }) => {
  let score = 100;
  score -= Math.min(30, pendingRequests * 5);
  score -= Math.min(40, highRiskDatasets * 8);
  score -= totalDatasets === 0 ? 0 : Math.floor((highRiskDatasets / totalDatasets) * 20);
  return Math.max(0, Math.min(100, score));
};
