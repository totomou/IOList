import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import ProjectsManager from "@/components/projects/ProjectsManager";
import UpdateChecker from "@/components/common/UpdateChecker";

export default function HomePage() {
  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Typography variant="h1" gutterBottom>📁 Projets</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Sélectionnez le projet actif, créez-en un nouveau, archivez ou importez un projet. Toutes les vues travaillent sur le projet actif.
      </Typography>
      <ProjectsManager />
      <UpdateChecker />
    </Container>
  );
}
