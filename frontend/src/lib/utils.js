export const getDifficultyPillClass = (difficulty) => {
  switch (difficulty?.toLowerCase()) {
    case "easy":
      return "pill-easy";
    case "medium":
      return "pill-medium";
    case "hard":
      return "pill-hard";
    default:
      return "pill-neutral";
  }
};

export const formatDifficulty = (difficulty) =>
  difficulty ? difficulty.charAt(0).toUpperCase() + difficulty.slice(1).toLowerCase() : "";
