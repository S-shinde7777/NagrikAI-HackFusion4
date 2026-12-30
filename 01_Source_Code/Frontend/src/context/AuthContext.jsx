import {
  createContext,
  useContext,
  useEffect,
  useState,
} from "react";

import api from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const verifySession = async () => {
      const token = localStorage.getItem("nagrikai_token");

      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const response = await api.get("/auth/me");

        if (response.data?.success && response.data?.user) {
          setUser(response.data.user);
        } else {
          localStorage.removeItem("nagrikai_token");
          setUser(null);
        }
      } catch {
        localStorage.removeItem("nagrikai_token");
        setUser(null);
      } finally {
        setLoading(false);
      }
    };

    verifySession();
  }, []);

  const login = async (email, password) => {
    const response = await api.post("/auth/login", {
      email,
      password,
    });

    const { token, user: authenticatedUser } = response.data;

    if (!response.data?.success || !token || !authenticatedUser) {
      throw new Error("Invalid login response from server.");
    }

    if (!["ADMIN", "OFFICER"].includes(authenticatedUser.role)) {
      throw new Error("This account does not have dashboard access.");
    }

    localStorage.setItem("nagrikai_token", token);
    setUser(authenticatedUser);

    return authenticatedUser;
  };

  const logout = () => {
    localStorage.removeItem("nagrikai_token");
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        logout,
        isAuthenticated: Boolean(user),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider.");
  }

  return context;
}
