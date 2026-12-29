import { useCallback, useEffect, useState } from 'react';
import {
  clearByokConfig,
  getActiveSupabaseConfig,
  getSupabase,
  type ActiveSupabaseConfig,
} from '@/src/lib/supabase';
import { fetchMyProfile, signOut } from '@/src/features/auth/api';
import {
  canAccessModule,
  getAllowedNavItems,
  getDefaultModuleForRole,
  NAV_ITEMS,
  ROLE_LABELS,
  type ModuleId,
} from '@/src/features/auth/permissions';
import {
  AccessDeniedView,
  AccountInactiveScreen,
  LoginScreen,
  PasswordRecoveryScreen,
  SupabaseConfigScreen,
} from '@/src/features/auth/AuthScreens';
import { fetchReferenceData, type ReferenceData } from '@/src/features/shared/api';
import { AppShell } from '@/src/components/AppShell';
import { DepartmentDashboardView } from '@/src/features/dashboard/DepartmentDashboardView';
import { DepartmentReportsView } from '@/src/features/reports/DepartmentReportsView';
import { ReceivingView } from '@/src/features/receiving/ReceivingView';
import { CreditSaleView } from '@/src/features/credit-sale/CreditSaleView';
import { DeliveryOrderView } from '@/src/features/delivery-order/DeliveryOrderView';
import { CashSaleView } from '@/src/features/cash-sale/CashSaleView';
import { SalesInvoicesView } from '@/src/features/sales-invoices/SalesInvoicesView';
import { PaymentsInView } from '@/src/features/payments-in/PaymentsInView';
import { ExchangeView } from '@/src/features/exchange/ExchangeView';
import { PurchasesView } from '@/src/features/purchases/PurchasesView';
import { PaymentsOutView } from '@/src/features/payments-out/PaymentsOutView';
import { SalesReturnsView } from '@/src/features/sales-returns/SalesReturnsView';
import { CollectorView } from '@/src/features/collector/CollectorView';
import { InventoryView } from '@/src/features/inventory/InventoryView';
import { CatalogView } from '@/src/features/catalog/CatalogView';
import { LedgerView } from '@/src/features/ledger/LedgerView';
import { MastersView } from '@/src/features/masters/MastersView';
import { InvoiceReviewView } from '@/src/features/accounting/InvoiceReviewView';
import { LeadershipReportView } from '@/src/features/accounting/LeadershipReportView';
import { DailyCashView } from '@/src/features/accounting/DailyCashView';
import { ReceivablesView } from '@/src/features/accounting/ReceivablesView';
import { extractPgError } from '@/src/lib/format';
import type { Profile } from '@/src/types/database';

function readHashModule(): ModuleId | null {
  const hash = window.location.hash.replace(/^#\/?/, '').trim();
  if (!hash) return null;
  const exists = NAV_ITEMS.some((item) => item.id === hash);
  return exists ? (hash as ModuleId) : null;
}

export default function App() {
  const [activeConfig, setActiveConfig] = useState<ActiveSupabaseConfig | null>(
    () => getActiveSupabaseConfig(),
  );
  const [showConfigEditor, setShowConfigEditor] = useState(false);

  const [authLoading, setAuthLoading] = useState(() => getActiveSupabaseConfig() !== null);
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | undefined>(undefined);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [refs, setRefs] = useState<ReferenceData | null>(null);
  const [refsLoading, setRefsLoading] = useState(false);
  const [refsError, setRefsError] = useState<string | null>(null);

  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');

  const resetAuthState = useCallback(() => {
    setUserId(null);
    setUserEmail(undefined);
    setIsPasswordRecovery(false);
    setProfile(null);
    setProfileError(null);
    setRefs(null);
    setRefsError(null);
  }, []);

  const loadSessionAndProfile = useCallback(async () => {
    if (!getActiveSupabaseConfig()) {
      setAuthLoading(false);
      return;
    }
    setAuthLoading(true);
    setProfileError(null);
    try {
      const supabase = getSupabase();
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
      const session = data.session;
      if (!session) {
        resetAuthState();
        return;
      }

      setUserId(session.user.id);
      setUserEmail(session.user.email);

      const loadedProfile = await fetchMyProfile(session.user.id);
      setProfile(loadedProfile);

      if (loadedProfile && loadedProfile.is_active) {
        const hashMod = readHashModule();
        setActiveModule(hashMod ?? getDefaultModuleForRole(loadedProfile.role));
      }
    } catch (err) {
      setProfileError(extractPgError(err));
    } finally {
      setAuthLoading(false);
    }
  }, [resetAuthState]);

  const loadRefs = useCallback(async () => {
    if (!getActiveSupabaseConfig()) return;
    const role = profile?.role;
    if (!role) return;
    setRefsLoading(true);
    setRefsError(null);
    try {
      const data = await fetchReferenceData(role);
      setRefs(data);
    } catch (err) {
      setRefsError(extractPgError(err));
    } finally {
      setRefsLoading(false);
    }
  }, [profile?.role]);

  useEffect(() => {
    if (!activeConfig) {
      setAuthLoading(false);
      return;
    }
    const supabase = getSupabase();
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      }
      if (!session) {
        resetAuthState();
      }
    });
    void loadSessionAndProfile();

    const onHashChange = () => {
      const next = readHashModule();
      if (next) setActiveModule(next);
    };
    window.addEventListener('hashchange', onHashChange);

    return () => {
      listener.subscription.unsubscribe();
      window.removeEventListener('hashchange', onHashChange);
    };
  }, [activeConfig, loadSessionAndProfile, resetAuthState]);

  useEffect(() => {
    if (profile && profile.is_active) {
      void loadRefs();
    }
  }, [profile, loadRefs]);

  function handleSelectModule(id: ModuleId) {
    setActiveModule(id);
    window.location.hash = `#/${id}`;
  }

  function handleByokSaved() {
    resetAuthState();
    setShowConfigEditor(false);
    setActiveConfig(getActiveSupabaseConfig());
  }

  function handleByokClear() {
    clearByokConfig();
    resetAuthState();
    setShowConfigEditor(false);
    setActiveConfig(getActiveSupabaseConfig());
    window.location.hash = '';
  }

  async function handleSignOut() {
    try {
      await signOut();
    } finally {
      resetAuthState();
      window.location.hash = '';
    }
  }

  if (!activeConfig || showConfigEditor) {
    return (
      <SupabaseConfigScreen
        initialConfig={activeConfig}
        onSaved={handleByokSaved}
        onCancel={activeConfig ? () => setShowConfigEditor(false) : undefined}
        onClear={handleByokClear}
      />
    );
  }

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-600">
        Memeriksa sesi operasional...
      </div>
    );
  }

  if (isPasswordRecovery) {
    return (
      <PasswordRecoveryScreen
        onCompleted={() => {
          setIsPasswordRecovery(false);
          void loadSessionAndProfile();
        }}
      />
    );
  }

  if (!userId) {
    return (
      <LoginScreen
        activeConfig={activeConfig}
        onSuccess={() => void loadSessionAndProfile()}
        onOpenConfig={() => setShowConfigEditor(true)}
      />
    );
  }

  if (!profile || !profile.is_active) {
    return (
      <AccountInactiveScreen
        email={userEmail}
        reason={profileError ?? undefined}
        onSignOut={() => void handleSignOut()}
        onOpenConfig={() => setShowConfigEditor(true)}
      />
    );
  }

  const defaultBranchId =
    profile.branch_id ??
    refs?.branches.find((b) => b.is_head_office)?.id ??
    refs?.branches[0]?.id ??
    '';
  const activeBranch =
    refs?.branches.find((b) => b.id === defaultBranchId) ?? null;
  const allowedModules = getAllowedNavItems(profile.role).map((n) => n.id);
  const currentNav = NAV_ITEMS.find((n) => n.id === activeModule);
  const hasAccess = canAccessModule(profile.role, activeModule);

  function renderContent() {
    if (!hasAccess) {
      return (
        <AccessDeniedView
          moduleName={currentNav?.label ?? activeModule}
          roleLabel={ROLE_LABELS[profile!.role]}
        />
      );
    }

    if (!refs) {
      return (
        <div className="py-12 text-center text-sm text-slate-500">
          {refsError
            ? `Gagal memuat data referensi: ${refsError}`
            : 'Memuat data referensi cabang dan master...'}
        </div>
      );
    }

    switch (activeModule) {
      case 'dashboard':
        return (
          <DepartmentDashboardView
            role={profile!.role}
            refs={refs}
            onNavigate={handleSelectModule}
            allowedModules={allowedModules}
          />
        );
      case 'credit-sale':
        return (
          <CreditSaleView
            refs={refs}
            defaultBranchId={defaultBranchId}
            onDataChanged={() => void loadRefs()}
          />
        );
      case 'delivery-order':
        return (
          <DeliveryOrderView
            refs={refs}
            onDataChanged={() => void loadRefs()}
          />
        );
      case 'cash-sale':
        return (
          <CashSaleView
            refs={refs}
            defaultBranchId={defaultBranchId}
            onDataChanged={() => void loadRefs()}
          />
        );
      case 'sales-invoices':
        return (
          <SalesInvoicesView
            refs={refs}
            onDataChanged={() => void loadRefs()}
          />
        );
      case 'receivables':
        return (
          <ReceivablesView
            refs={refs}
            onNavigate={handleSelectModule}
            canRecordPayments={
              profile!.role === 'owner' ||
              profile!.role === 'finance' ||
              profile!.role === 'accounting'
            }
          />
        );
      case 'invoice-review':
        return <InvoiceReviewView refs={refs} />;
      case 'leadership-report':
        return <LeadershipReportView />;
      case 'admin-reports':
      case 'warehouse-reports':
      case 'accounting-reports':
        return (
          <DepartmentReportsView
            moduleId={activeModule}
            refs={refs}
          />
        );
      case 'receiving':
        return <ReceivingView refs={refs} />;
      case 'daily-cash':
        return <DailyCashView />;
      case 'payments-in':
        return (
          <PaymentsInView
            refs={refs}
            onDataChanged={() => void loadRefs()}
          />
        );
      case 'exchange':
        return (
          <ExchangeView
            refs={refs}
            defaultBranchId={defaultBranchId}
            onDataChanged={() => void loadRefs()}
          />
        );
      case 'purchases':
        return (
          <PurchasesView
            refs={refs}
            defaultBranchId={defaultBranchId}
            onDataChanged={() => void loadRefs()}
            canPostPurchases={
              profile!.role === 'owner' || profile!.role === 'admin'
            }
            canPrintPurchaseInvoices={
              profile!.role === 'owner' ||
              profile!.role === 'accounting' ||
              profile!.role === 'finance'
            }
          />
        );
      case 'payments-out':
        return (
          <PaymentsOutView
            refs={refs}
            defaultBranchId={defaultBranchId}
            onDataChanged={() => void loadRefs()}
          />
        );
      case 'sales-returns':
        return (
          <SalesReturnsView
            refs={refs}
            defaultBranchId={defaultBranchId}
            onDataChanged={() => void loadRefs()}
          />
        );
      case 'collector':
        return (
          <CollectorView
            refs={refs}
            userId={userId!}
            defaultBranchId={defaultBranchId}
            onDataChanged={() => void loadRefs()}
          />
        );
      case 'inventory':
        return (
          <InventoryView
            refs={refs}
            onRefreshRefs={() => void loadRefs()}
          />
        );
      case 'catalog':
        return <CatalogView refs={refs} branchId={defaultBranchId} />;
      case 'ledger':
        return <LedgerView />;
      case 'masters':
        return (
          <MastersView
            refs={refs}
            defaultBranchId={defaultBranchId}
            onDataChanged={() => void loadRefs()}
            canManageUsers={profile!.role === 'owner'}
          />
        );
    }
  }

  return (
    <AppShell
      profile={profile}
      activeBranch={activeBranch}
      activeModule={activeModule}
      onSelectModule={handleSelectModule}
      onRefreshRefs={() => void loadRefs()}
      isRefreshingRefs={refsLoading}
      onSignOut={() => void handleSignOut()}
    >
      {renderContent()}
    </AppShell>
  );
}
