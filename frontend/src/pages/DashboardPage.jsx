import { useNavigate } from "react-router";
import { useUser } from "@clerk/react";
import { useCallback, useState } from "react";
import { useActiveSessions, useCreateSession, useMyRecentSessions } from "../hooks/useSessions";

import Navbar from "../components/Navbar";
import WelcomeSection from "../components/WelcomeSection";
import StatsCards from "../components/StatsCards";
import ActiveSessions from "../components/ActiveSessions";
import RecentSessions from "../components/RecentSessions";
import CreateSessionModal from "../components/CreateSessionModal";

function DashboardPage() {
  const navigate = useNavigate();
  const { user } = useUser();
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [roomConfig, setRoomConfig] = useState({ problem: "", difficulty: "", maxParticipants: 1, codeSync: true });

  const createSessionMutation = useCreateSession();

  const {
    data: activeSessionsData,
    isLoading: loadingActiveSessions,
    isError: activeSessionsError,
  } = useActiveSessions();
  const { data: recentSessionsData, isLoading: loadingRecentSessions } = useMyRecentSessions();

  const handleCreateRoom = () => {
    if (!roomConfig.problem || !roomConfig.difficulty) return;

    createSessionMutation.mutate(
      {
        problem: roomConfig.problem,
        difficulty: roomConfig.difficulty.toLowerCase(),
        maxParticipants: roomConfig.maxParticipants,
        codeSync: roomConfig.codeSync,
      },
      {
        onSuccess: (data) => {
          setShowCreateModal(false);
          navigate(`/session/${data.session._id}`);
        },
      }
    );
  };

  const closeModal = useCallback(() => setShowCreateModal(false), []);

  const activeSessions = activeSessionsData?.sessions || [];
  const recentSessions = recentSessionsData?.sessions || [];

  const isUserInSession = (session) => {
    if (!user?.id) return false;
    return (
      session.host?.clerkId === user.id || (session.participants || []).some((p) => p?.clerkId === user.id)
    );
  };

  return (
    <>
      <div className="min-h-screen bg-base-200">
        <Navbar />

        <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
          <WelcomeSection onCreateSession={() => setShowCreateModal(true)} />

          <StatsCards
            activeSessionsCount={activeSessions.length}
            recentSessionsCount={recentSessions.length}
          />

          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1.6fr_1fr]">
            <ActiveSessions
              sessions={activeSessions}
              isLoading={loadingActiveSessions}
              isError={activeSessionsError}
              isUserInSession={isUserInSession}
            />
            <RecentSessions sessions={recentSessions} isLoading={loadingRecentSessions} />
          </div>
        </main>
      </div>

      <CreateSessionModal
        isOpen={showCreateModal}
        onClose={closeModal}
        roomConfig={roomConfig}
        setRoomConfig={setRoomConfig}
        onCreateRoom={handleCreateRoom}
        isCreating={createSessionMutation.isPending}
      />
    </>
  );
}

export default DashboardPage;
