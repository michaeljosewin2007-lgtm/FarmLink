// Smart Farmer-Buyer Matching Engine
// Calculates a multi-criteria weighted match score between crop listings and buyer requirements

function normalize(str) {
  if (!str) return '';
  return str.toLowerCase().trim();
}

/**
 * Calculates matching score between a listing and a requirement
 * Weights:
 * - Crop Match: 40%
 * - Quantity Match: 20%
 * - Location Match: 20%
 * - Quality Grade: 10%
 * - Date Range: 10%
 */
function calculateMatch(listing, requirement) {
  let score = 0;
  const reasons = [];

  const listingCrop = normalize(listing.crop_name);
  const reqCrop = normalize(requirement.crop_name);

  // 1. Crop Name Match (40 pts)
  if (listingCrop === reqCrop) {
    score += 40;
    reasons.push('Exact crop match');
  } else if (listingCrop.includes(reqCrop) || reqCrop.includes(listingCrop)) {
    score += 30;
    reasons.push('Strong crop match');
  } else if (listing.category && requirement.category && listing.category === requirement.category) {
    score += 15;
    reasons.push('Same produce category');
  } else {
    // If crop doesn't match at all, not a viable match
    return { score: 0, percentage: 0, reasons: [] };
  }

  // 2. Quantity Match (20 pts)
  const lQty = Number(listing.quantity) || 0;
  const rQty = Number(requirement.quantity) || 0;
  if (lQty > 0 && rQty > 0) {
    const ratio = Math.min(lQty, rQty) / Math.max(lQty, rQty);
    if (ratio >= 0.75) {
      score += 20;
      reasons.push('Volume closely matches requirement');
    } else if (ratio >= 0.4) {
      score += 12;
      reasons.push('Partial volume match');
    } else {
      score += 5;
    }
  }

  // 3. Location Match (20 pts)
  const lLoc = normalize(listing.location + ' ' + (listing.district || '') + ' ' + (listing.state || ''));
  const rLoc = normalize(requirement.preferred_location + ' ' + (requirement.district || '') + ' ' + (requirement.state || ''));

  if (listing.district && requirement.district && normalize(listing.district) === normalize(requirement.district)) {
    score += 20;
    reasons.push(`Same district (${listing.district})`);
  } else if (listing.state && requirement.state && normalize(listing.state) === normalize(requirement.state)) {
    score += 14;
    reasons.push(`Same state (${listing.state})`);
  } else if (lLoc.includes(rLoc) || rLoc.includes(lLoc)) {
    score += 12;
    reasons.push('Nearby region match');
  } else {
    score += 4;
  }

  // 4. Quality Grade (10 pts)
  if (!requirement.quality_grade || requirement.quality_grade === 'Any' || normalize(listing.quality_grade) === normalize(requirement.quality_grade)) {
    score += 10;
    reasons.push('Quality grade meets expectation');
  } else {
    score += 4;
  }

  // 5. Date Compatibility (10 pts)
  if (listing.available_from_date && requirement.required_by_date) {
    const avail = new Date(listing.available_from_date).getTime();
    const reqDate = new Date(requirement.required_by_date).getTime();
    if (avail <= reqDate) {
      score += 10;
      reasons.push('Ready in time for required date');
    } else {
      score += 2;
    }
  } else {
    score += 7;
  }

  const finalScore = Math.min(Math.round(score), 100);

  return {
    score: finalScore,
    percentage: finalScore,
    reasons,
    confidence: finalScore >= 80 ? 'High' : finalScore >= 60 ? 'Moderate' : 'Fair',
  };
}

module.exports = { calculateMatch };
