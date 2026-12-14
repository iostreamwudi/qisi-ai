'use client';

import { useCallback, useEffect, useState } from 'react';
import { Cloud, CloudCheck, Loader2, LogOut, UserCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

export interface ClientAccount {
  id: string;
  identifier: string;
  displayName: string;
  ownerId: string;
  createdAt: string;
}

const ACCOUNT_SYNC_EVENT = 'qisi-account-updated';

function broadcastAccountUpdate(account: ClientAccount | null) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<ClientAccount | null>(ACCOUNT_SYNC_EVENT, { detail: account }));
  }
}

export function useQisiAccount() {
  const [account, setAccount] = useState<ClientAccount | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch('/api/auth/me', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : { account: null }))
      .then((data: { account?: ClientAccount | null }) => {
        if (alive) setAccount(data.account ?? null);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoaded(true);
      });

    const onSync = (e: Event) => {
      const detail = (e as CustomEvent<ClientAccount | null>).detail ?? null;
      setAccount(detail);
    };
    window.addEventListener(ACCOUNT_SYNC_EVENT, onSync);
    return () => {
      alive = false;
      window.removeEventListener(ACCOUNT_SYNC_EVENT, onSync);
    };
  }, []);

  const updateAccount = useCallback((next: ClientAccount | null) => {
    setAccount(next);
    broadcastAccountUpdate(next);
  }, []);

  const logout = useCallback(async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    updateAccount(null);
    toast.success('已退出云端账号，切换回本机免登录模式');
    window.location.reload();
  }, [updateAccount]);

  return { account, loaded, setAccount: updateAccount, logout };
}

export function AccountAuthDialog({
  open,
  onOpenChange,
  account,
  onAccountChange,
  defaultTab = 'login',
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly account: ClientAccount | null;
  readonly onAccountChange: (account: ClientAccount | null) => void;
  readonly defaultTab?: 'login' | 'register';
}) {
  const [tab, setTab] = useState<'login' | 'register'>(defaultTab);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorText, setErrorText] = useState('');

  useEffect(() => {
    if (open) {
      setErrorText('');
      setTab(defaultTab);
    }
  }, [open, defaultTab]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setErrorText('');
    setBusy(true);
    try {
      const endpoint = tab === 'register' ? '/api/auth/register' : '/api/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
          ...(tab === 'register' ? { displayName: displayName.trim() } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        account?: ClientAccount;
        movedLessons?: number;
        error?: string;
      };
      if (!res.ok || !data.account) {
        setErrorText(data.error || (tab === 'register' ? '注册失败，请检查输入' : '登录失败'));
        return;
      }
      onAccountChange(data.account);
      onOpenChange(false);
      setPassword('');
      const mergedHint =
        data.movedLessons && data.movedLessons > 0
          ? `，已自动合并本机 ${data.movedLessons} 份教案`
          : '';
      toast.success(
        tab === 'register'
          ? `欢迎 ${data.account.displayName}，云端账号已开通${mergedHint}`
          : `欢迎回来，${data.account.displayName}${mergedHint}`,
      );
      window.location.reload();
    } catch {
      setErrorText('网络请求异常，请稍后重试');
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      onAccountChange(null);
      onOpenChange(false);
      toast.success('已退出云端账号，切换回本机免登录模式');
      window.location.reload();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[420px] p-6">
        {account ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex size-11 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                <UserCheck className="size-5" />
              </div>
              <div>
                <DialogTitle className="text-[16px] font-semibold">
                  {account.displayName}
                </DialogTitle>
                <DialogDescription className="text-[12.5px]">
                  账号：{account.identifier}
                </DialogDescription>
              </div>
            </div>
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] px-3.5 py-3 text-[12.5px] leading-relaxed text-emerald-900 dark:text-emerald-200">
              你的「我的教案」「备课档案」与全部配套课件已实时云端同步。在教室一体机或家里的电脑上登录同一账号即可直接上课放映。
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="h-9 rounded-lg border border-border px-4 text-[13px] text-foreground hover:bg-muted"
              >
                关闭
              </button>
              <button
                type="button"
                data-testid="qisi-account-logout-btn"
                disabled={busy}
                onClick={() => void handleLogout()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-destructive/30 bg-destructive/10 px-4 text-[13px] font-medium text-destructive hover:bg-destructive/15 disabled:opacity-50"
              >
                <LogOut className="size-3.5" />
                退出登录
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <DialogTitle className="text-[17px] font-semibold">
                教师云端账号 · 跨电脑同步
              </DialogTitle>
              <DialogDescription className="mt-1 text-[12.5px] leading-relaxed">
                登录或 3 秒免费注册后，将自动合并本机已创建的教案、课件与备课档案，办公室备完课，教室电脑登录直接放。
              </DialogDescription>
            </div>

            <div className="grid grid-cols-2 rounded-lg bg-muted p-1 text-[13px]">
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  setErrorText('');
                }}
                className={cn(
                  'h-8 rounded-md font-medium transition-colors',
                  tab === 'login'
                    ? 'bg-background text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                账号登录
              </button>
              <button
                type="button"
                data-testid="qisi-auth-tab-register"
                onClick={() => {
                  setTab('register');
                  setErrorText('');
                }}
                className={cn(
                  'h-8 rounded-md font-medium transition-colors',
                  tab === 'register'
                    ? 'bg-background text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                免费注册
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
              <div className="space-y-1">
                <label className="text-[12px] font-medium text-foreground">
                  邮箱或账号名
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="如 teacher@school.edu.cn 或 zhanglaoshi"
                  data-testid="qisi-auth-identifier"
                  className="h-9 w-full rounded-lg border border-border bg-background px-3 text-[13px] outline-none focus:border-[#0e7490]"
                />
              </div>

              {tab === 'register' ? (
                <div className="space-y-1">
                  <label className="text-[12px] font-medium text-foreground">
                    教师称呼（选填）
                  </label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="如 王老师、李老师"
                    data-testid="qisi-auth-displayname"
                    className="h-9 w-full rounded-lg border border-border bg-background px-3 text-[13px] outline-none focus:border-[#0e7490]"
                  />
                </div>
              ) : null}

              <div className="space-y-1">
                <label className="text-[12px] font-medium text-foreground">
                  登录密码（至少 6 位）
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="请输入密码"
                  data-testid="qisi-auth-password"
                  className="h-9 w-full rounded-lg border border-border bg-background px-3 text-[13px] outline-none focus:border-[#0e7490]"
                />
              </div>

              {errorText ? (
                <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-[12px] text-destructive">
                  {errorText}
                </div>
              ) : null}

              <button
                type="submit"
                disabled={busy}
                data-testid="qisi-auth-submit"
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#0e7490] text-[13.5px] font-medium text-white transition-colors hover:bg-[#0c637a] disabled:opacity-50"
              >
                {busy ? <Loader2 className="size-4 animate-spin" /> : null}
                {tab === 'register' ? '免费注册并同步本机教案' : '登录并同步云端数据'}
              </button>
            </form>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function AccountSyncButton({ className }: { className?: string }) {
  const { account, loaded, setAccount } = useQisiAccount();
  const [open, setOpen] = useState(false);

  if (!loaded) return null;

  return (
    <>
      <button
        type="button"
        data-testid="qisi-account-sync-btn"
        onClick={() => setOpen(true)}
        title={
          account
            ? `已登录云端账号（${account.identifier}），办公室与教室电脑自动同步`
            : '登录或免费注册云端账号，实现办公室备课 → 教室电脑同步打开'
        }
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium transition-colors',
          account
            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300'
            : 'border-border/75 bg-background/80 text-muted-foreground hover:border-[#0e7490]/40 hover:text-foreground',
          className,
        )}
      >
        {account ? (
          <>
            <CloudCheck className="size-3.5 text-emerald-600 dark:text-emerald-400" />
            <span className="max-w-[110px] truncate">{account.displayName}</span>
          </>
        ) : (
          <>
            <Cloud className="size-3.5 text-[#0e7490] dark:text-cyan-400" />
            <span>登录 · 跨电脑同步</span>
          </>
        )}
      </button>

      <AccountAuthDialog
        open={open}
        onOpenChange={setOpen}
        account={account}
        onAccountChange={setAccount}
      />
    </>
  );
}
