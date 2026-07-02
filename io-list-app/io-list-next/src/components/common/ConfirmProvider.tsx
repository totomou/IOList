"use client";
import * as React from "react";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogActions from "@mui/material/DialogActions";
import Button from "@mui/material/Button";

type ConfirmFn = (message: string, title?: string) => Promise<boolean>;
const Ctx = React.createContext<ConfirmFn>(async () => false);
export const useConfirm = () => React.useContext(Ctx);

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const [title, setTitle] = React.useState("Confirmation");
  const resolver = React.useRef<(v: boolean) => void>(() => {});

  const confirm = React.useCallback<ConfirmFn>((msg, ttl = "Confirmation") => {
    setMessage(msg);
    setTitle(ttl);
    setOpen(true);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const close = (v: boolean) => {
    setOpen(false);
    resolver.current(v);
  };

  return (
    <Ctx.Provider value={confirm}>
      {children}
      <Dialog open={open} onClose={() => close(false)}>
        <DialogTitle>{title}</DialogTitle>
        <DialogContent>
          <DialogContentText>{message}</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => close(false)} color="inherit">Annuler</Button>
          <Button onClick={() => close(true)} variant="contained" color="error">Confirmer</Button>
        </DialogActions>
      </Dialog>
    </Ctx.Provider>
  );
}
