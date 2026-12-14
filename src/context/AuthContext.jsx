import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { supabase } from '../config/supabase.js';
import { logoutCustomer, refreshCustomerSession } from '../services/authService.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminPermissions, setAdminPermissions] = useState([]);
  const [isSupportStaff, setIsSupportStaff] = useState(false);
  const [supportPermissions, setSupportPermissions] = useState([]);
  const [loading, setLoading] = useState(Boolean(supabase));
  const roleRequest = useRef(0);
  const sessionEventVersion = useRef(0);

  const loadRole = useCallback(async (currentUser) => {
    const requestId = ++roleRequest.current;

    if (!currentUser || !supabase) {
      setIsAdmin(false);
      setAdminPermissions([]);
      setIsSupportStaff(false);
      setSupportPermissions([]);
      return false;
    }

    const { data, error } = await supabase
      .from('profiles')
      .select('role,admin_permissions_configured')
      .eq('id', currentUser.id)
      .maybeSingle();

    if (requestId !== roleRequest.current) return;
    if (error) {
      setIsAdmin(false);
      setAdminPermissions([]);
      setIsSupportStaff(false);
      setSupportPermissions([]);
      return null;
    }
    const administrator = data?.role === 'admin';
    const supportStaff = data?.role === 'support_staff';
    setIsAdmin(administrator);
    setIsSupportStaff(supportStaff);

    if (administrator) {
      setIsSupportStaff(false);
      setSupportPermissions([]);
      if (!data.admin_permissions_configured) {
        setAdminPermissions(['*']);
        return true;
      }
      const { data: grants, error: grantsError } = await supabase
        .from('admin_permission_grants')
        .select('permission_key')
        .eq('user_id', currentUser.id);
      if (requestId !== roleRequest.current) return;
      setAdminPermissions(grantsError ? [] : (grants || []).map((grant) => grant.permission_key));
      return true;
    }

    setAdminPermissions([]);
    if (!supportStaff) {
      setSupportPermissions([]);
      return false;
    }

    const { data: supportGrants, error: supportError } = await supabase
      .from('support_permission_grants')
      .select('permission_key')
      .eq('user_id', currentUser.id);
    if (requestId !== roleRequest.current) return;
    setSupportPermissions(supportError ? [] : (supportGrants || []).map((grant) => grant.permission_key));
    return false;
  }, []);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return undefined;
    }

    let active = true;

    const applySession = async (nextSession, version) => {
      if (!active || version !== sessionEventVersion.current) return;

      setSession(nextSession ?? null);
      setUser(nextSession?.user ?? null);
      setLoading(true);

      const roleCheck = await loadRole(nextSession?.user ?? null);
      if (!active || version !== sessionEventVersion.current) return;

      if (nextSession?.user && (roleCheck === true || roleCheck === null)) {
        // The storefront is customer-only. Remove administrator or unverifiable sessions.
        await supabase.auth.signOut({ scope: 'local' });
        if (!active || version !== sessionEventVersion.current) return;
        setSession(null);
        setUser(null);
        setIsAdmin(false);
        setAdminPermissions([]);
        setIsSupportStaff(false);
        setSupportPermissions([]);
      }

      if (active && version === sessionEventVersion.current) setLoading(false);
    };

    // Subscribe before reading the initial session so an older getSession()
    // response cannot overwrite a newer sign-in event.
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      const version = ++sessionEventVersion.current;
      Promise.resolve().then(() => applySession(nextSession, version));
    });

    const initialVersion = sessionEventVersion.current;
    supabase.auth.getSession()
      .then(({ data, error }) => {
        if (error) throw error;
        if (active && initialVersion === sessionEventVersion.current) {
          return applySession(data.session, initialVersion);
        }
        return undefined;
      })
      .catch(() => {
        if (active && initialVersion === sessionEventVersion.current) {
          setSession(null);
          setUser(null);
          setIsAdmin(false);
          setAdminPermissions([]);
          setIsSupportStaff(false);
          setSupportPermissions([]);
          setLoading(false);
        }
      });

    return () => {
      active = false;
      sessionEventVersion.current += 1;
      roleRequest.current += 1;
      authListener.subscription.unsubscribe();
    };
  }, [loadRole]);

  const signOut = useCallback(async () => {
    const { error } = await logoutCustomer();
    if (error) throw error;
    setSession(null);
    setUser(null);
    setIsAdmin(false);
    setAdminPermissions([]);
    setIsSupportStaff(false);
    setSupportPermissions([]);
  }, []);

  const setCustomerSession = useCallback((nextSession) => {
    setSession(nextSession ?? null);
    setUser(nextSession?.user ?? null);
    setIsAdmin(false);
    setAdminPermissions([]);
    setIsSupportStaff(false);
    setSupportPermissions([]);
    setLoading(false);
  }, []);

  const refreshSession = useCallback(async () => {
    const { data, error } = await refreshCustomerSession();
    if (error) throw error;
    setSession(data.session);
    setUser(data.session?.user ?? null);
    await loadRole(data.session?.user ?? null);
    return data.session;
  }, [loadRole]);

  const value = useMemo(() => ({
    session,
    user,
    isAdmin,
    adminPermissions,
    isSupportStaff,
    supportPermissions,
    loading,
    isAuthenticated: Boolean(session?.user),
    signOut,
    refreshSession,
    setCustomerSession,
  }), [session, user, isAdmin, adminPermissions, isSupportStaff, supportPermissions, loading, signOut, refreshSession, setCustomerSession]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider.');
  return value;
}
