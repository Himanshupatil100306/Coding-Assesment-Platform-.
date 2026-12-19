package com.codeszone.repository;

import com.codeszone.entity.CompetitionParticipant;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface CompetitionParticipantRepository extends JpaRepository<CompetitionParticipant, Long> {

    Optional<CompetitionParticipant> findByCompetitionIdAndUserId(Long competitionId, Long userId);

    boolean existsByCompetitionIdAndUserId(Long competitionId, Long userId);

    /** Usernames are unique inside one competition (compared without regard to upper/lower case). */
    boolean existsByCompetitionIdAndUsernameIgnoreCase(Long competitionId, String username);

    List<CompetitionParticipant> findByUserId(Long userId);

    /** Every participation of every user (with the user loaded), for the global ranking. */
    @Query("select p from CompetitionParticipant p join fetch p.user")
    List<CompetitionParticipant> findEveryParticipationWithUser();

    long countByCompetitionId(Long competitionId);

    @Query("select p from CompetitionParticipant p join fetch p.user where p.competition.id = :competitionId")
    List<CompetitionParticipant> findAllWithUser(@Param("competitionId") Long competitionId);

    /** [competitionId, participantCount] for every competition that has participants. */
    @Query("select p.competition.id, count(p) from CompetitionParticipant p group by p.competition.id")
    List<Object[]> countPerCompetition();

    @Query("select p.competition.id from CompetitionParticipant p where p.user.id = :userId")
    List<Long> findJoinedCompetitionIds(@Param("userId") Long userId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from CompetitionParticipant p where p.competition.id = :competitionId")
    void deleteAllByCompetition(@Param("competitionId") Long competitionId);
}
