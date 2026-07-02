"use client";
import * as React from "react";
import Snackbar from "@mui/material/Snackbar";
import Alert from "@mui/material/Alert";

type ToastType = "success" | "error" | "warning" | "info";
interface ToastCtx {
  toast: (message: string, type?: ToastType) => void;
}

const Ctx = React.createContext<ToastCtx>({ toast: () => {} });
export const useToast = () => React.useContext(Ctx);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const [type, setType] = React.useState<ToastType>("info");

  const toast = React.useCallback((msg: string, t: ToastType = "info") => {
    setMessage(msg);
    setType(t);
    setOpen(true);
  }, []);

  return (
    <Ctx.Provider value={{ toast }}>
      {children}
      <Snackbar
        open={open}
        autoHideDuration={3000}
        onClose={() => setOpen(false)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        <Alert onClose={() => setOpen(false)} severity={type} variant="filled" sx={{ width: "100%" }}>
          {message}
        </Alert>
      </Snackbar>
    </Ctx.Provider>
  );
}
