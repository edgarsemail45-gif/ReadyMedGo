# =====================================================
# MIGRATION VERIFICATION SCRIPT
# =====================================================
# This script verifies that all history → assessments
# references have been updated correctly in the codebase
# =====================================================

Write-Host "VERIFYING MIGRATION: history to assessments" -ForegroundColor Cyan
Write-Host "=============================================" -ForegroundColor Cyan

$errors = @()
$warnings = @()

# =====================================================
# CHECK 1: Verify no remaining /history or /api/history references
# =====================================================
Write-Host "Check 1: Verifying no remaining /history or /api/history references..." -ForegroundColor Yellow

$historyRouteRefs = Select-String -Path "src/**/*.svelte", "src/**/*.ts", "src/**/*.js", "server.js" -Pattern "/history|/api/history" -AllMatches

if ($historyRouteRefs) {
    $errors += "Found remaining /history or /api/history references:"
    foreach ($ref in $historyRouteRefs) {
        $errors += "  - $($ref.Filename):$($ref.LineNumber): $($ref.Line.Trim())"
    }
} else {
    Write-Host "✅ No /history or /api/history references found" -ForegroundColor Green
}

# =====================================================
# CHECK 2: Verify no remaining history_id or previous_history_id references
# =====================================================
Write-Host "Check 2: Verifying no remaining history_id or previous_history_id references..." -ForegroundColor Yellow

$historyIdRefs = Select-String -Path "src/**/*.svelte", "src/**/*.ts", "src/**/*.js", "server.js" -Pattern "history_id|previous_history_id" -AllMatches

if ($historyIdRefs) {
    $errors += "Found remaining history_id or previous_history_id references:"
    foreach ($ref in $historyIdRefs) {
        $errors += "  - $($ref.Filename):$($ref.LineNumber): $($ref.Line.Trim())"
    }
} else {
    Write-Host "✅ No history_id or previous_history_id references found" -ForegroundColor Green
}

# =====================================================
# CHECK 3: Verify no remaining FROM history, INSERT INTO history, etc.
# =====================================================
Write-Host "Check 3: Verifying no remaining SQL history table references..." -ForegroundColor Yellow

$historyTableRefs = Select-String -Path "src/**/*.svelte", "src/**/*.ts", "src/**/*.js", "server.js", "*.sql" -Pattern "FROM history|INSERT INTO history|UPDATE history|DELETE FROM history" -AllMatches

if ($historyTableRefs) {
    $errors += "Found remaining SQL history table references:"
    foreach ($ref in $historyTableRefs) {
        $errors += "  - $($ref.Filename):$($ref.LineNumber): $($ref.Line.Trim())"
    }
} else {
    Write-Host "✅ No SQL history table references found" -ForegroundColor Green
}

# =====================================================
# CHECK 4: Verify assessments references exist where expected
# =====================================================
Write-Host "Check 4: Verifying assessments references exist where expected..." -ForegroundColor Yellow

$assessmentsApiRefs = Select-String -Path "src/**/*.svelte", "src/**/*.ts", "src/**/*.js", "server.js" -Pattern "/api/assessments" -AllMatches

if ($assessmentsApiRefs) {
    Write-Host "✅ Found $($assessmentsApiRefs.Count) /api/assessments references" -ForegroundColor Green
} else {
    $warnings += "No /api/assessments references found - this may be expected if not using the API"
}

$assessmentsRouteRefs = Select-String -Path "src/**/*.svelte", "src/**/*.ts", "src/**/*.js" -Pattern "/assessments" -AllMatches

if ($assessmentsRouteRefs) {
    Write-Host "✅ Found $($assessmentsRouteRefs.Count) /assessments route references" -ForegroundColor Green
} else {
    $warnings += "No /assessments route references found - this may be expected if not using the route"
}

# =====================================================
# CHECK 5: Verify assessment_id and previous_assessment_id references exist
# =====================================================
Write-Host "Check 5: Verifying assessment_id and previous_assessment_id references..." -ForegroundColor Yellow

$assessmentIdRefs = Select-String -Path "src/**/*.svelte", "src/**/*.ts", "src/**/*.js", "server.js" -Pattern "assessment_id|previous_assessment_id" -AllMatches

if ($assessmentIdRefs) {
    Write-Host "✅ Found $($assessmentIdRefs.Count) assessment_id/previous_assessment_id references" -ForegroundColor Green
} else {
    $warnings += "No assessment_id or previous_assessment_id references found - this may be expected"
}

# =====================================================
# CHECK 6: Verify FROM assessments, INSERT INTO assessments, etc.
# =====================================================
Write-Host "Check 6: Verifying SQL assessments table references..." -ForegroundColor Yellow

$assessmentsTableRefs = Select-String -Path "src/**/*.svelte", "src/**/*.ts", "src/**/*.js", "server.js", "*.sql" -Pattern "FROM assessments|INSERT INTO assessments|UPDATE assessments|DELETE FROM assessments" -AllMatches

if ($assessmentsTableRefs) {
    Write-Host "✅ Found $($assessmentsTableRefs.Count) SQL assessments table references" -ForegroundColor Green
} else {
    $warnings += "No SQL assessments table references found - this may be expected"
}

# =====================================================
# CHECK 7: Verify route structure
# =====================================================
Write-Host "Check 7: Verifying route structure..." -ForegroundColor Yellow

if (Test-Path "src/routes/assessments") {
    Write-Host "✅ assessments route directory exists" -ForegroundColor Green
} else {
    $errors += "assessments route directory does not exist"
}

if (Test-Path "src/routes/history") {
    $errors += "Old history route directory still exists - should be removed"
} else {
    Write-Host "✅ Old history route directory properly removed" -ForegroundColor Green
}

# =====================================================
# CHECK 8: Verify SQL function updates
# =====================================================
Write-Host "Check 8: Verifying SQL function updates..." -ForegroundColor Yellow

if (Test-Path "process_approval_function.sql") {
    $functionContent = Get-Content "process_approval_function.sql" -Raw
    
    if ($functionContent -match "assessment_id") {
        Write-Host "✅ process_approval_function.sql uses assessment_id" -ForegroundColor Green
    } else {
        $errors += "process_approval_function.sql does not use assessment_id"
    }
    
    if ($functionContent -match "UPDATE assessments") {
        Write-Host "✅ process_approval_function.sql uses assessments table" -ForegroundColor Green
    } else {
        $errors += "process_approval_function.sql does not use assessments table"
    }
} else {
    $warnings += "process_approval_function.sql not found - this may be expected"
}

# =====================================================
# CHECK 9: Verify documentation updates
# =====================================================
Write-Host "Check 9: Verifying documentation updates..." -ForegroundColor Yellow

if (Test-Path "ASSESSMENT_AND_APPROVAL_ALGORITHM_GUIDE.txt") {
    $docContent = Get-Content "ASSESSMENT_AND_APPROVAL_ALGORITHM_GUIDE.txt" -Raw
    
    if ($docContent -match "assessments.*Assessment records") {
        Write-Host "✅ Documentation uses assessments terminology" -ForegroundColor Green
    } else {
        $warnings += "Documentation may not be fully updated to use assessments terminology"
    }
    
    if ($docContent -match "assessment_id") {
        Write-Host "✅ Documentation uses assessment_id" -ForegroundColor Green
    } else {
        $warnings += "Documentation may not be fully updated to use assessment_id"
    }
} else {
    $warnings += "ASSESSMENT_AND_APPROVAL_ALGORITHM_GUIDE.txt not found"
}

# =====================================================
# SUMMARY
# =====================================================
Write-Host "`n📊 VERIFICATION SUMMARY" -ForegroundColor Cyan
Write-Host "=======================" -ForegroundColor Cyan

if ($errors.Count -eq 0) {
    Write-Host "MIGRATION VERIFICATION PASSED!" -ForegroundColor Green
    Write-Host "✅ No errors found" -ForegroundColor Green
} else {
    Write-Host "MIGRATION VERIFICATION FAILED!" -ForegroundColor Red
    Write-Host "Found $($errors.Count) errors:" -ForegroundColor Red
    foreach ($error in $errors) {
        Write-Host "  ❌ $error" -ForegroundColor Red
    }
}

if ($warnings.Count -gt 0) {
    Write-Host "`n⚠️  WARNINGS ($($warnings.Count)):" -ForegroundColor Yellow
    foreach ($warning in $warnings) {
        Write-Host "  ⚠️  $warning" -ForegroundColor Yellow
    }
}

Write-Host "`n🔍 VERIFICATION COMPLETE" -ForegroundColor Cyan

if ($errors.Count -eq 0) {
    Write-Host "✅ Ready to proceed with database migration!" -ForegroundColor Green
    Write-Host "📋 Next steps:" -ForegroundColor Cyan
    Write-Host "  1. Run: .\apply_local_migration.ps1" -ForegroundColor White
    Write-Host "  2. Run: .\apply_azure_migration.ps1" -ForegroundColor White
    Write-Host "  3. Test your application" -ForegroundColor White
} else {
    Write-Host "❌ Fix the errors above before proceeding with database migration!" -ForegroundColor Red
    exit 1
}
