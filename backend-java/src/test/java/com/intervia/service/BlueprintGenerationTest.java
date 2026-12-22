package com.intervia.service;

import com.intervia.dto.SessionDto.BlueprintCompetency;
import com.intervia.model.BlueprintDocument;
import com.intervia.model.SessionDocument;
import com.intervia.repository.BlueprintRepository;
import com.intervia.repository.SessionRepository;
import com.mongodb.client.result.UpdateResult;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.task.TaskExecutor;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class BlueprintGenerationTest {
    @Mock private SessionRepository sessionRepository;
    @Mock private BlueprintRepository blueprintRepository;
    @Mock private GeminiService geminiService;
    @Mock private MongoTemplate mongoTemplate;
    @Mock private TaskExecutor taskExecutor;
    @InjectMocks private SessionService service;

    @Test
    void queuesOnceAndReturnsWithoutWaitingForGemini() {
        SessionDocument session = draft();
        AtomicReference<BlueprintDocument> stored = new AtomicReference<>();
        when(sessionRepository.findByIdAndUserId("session", "user")).thenReturn(Optional.of(session));
        when(blueprintRepository.findBySessionIdAndUserId("session", "user"))
                .thenAnswer(call -> Optional.ofNullable(stored.get()));
        when(blueprintRepository.save(any(BlueprintDocument.class))).thenAnswer(call -> {
            BlueprintDocument bp = call.getArgument(0);
            stored.set(bp);
            return bp;
        });

        assertThat(service.triggerBlueprint("user", "session").getStatus()).isEqualTo("running");
        assertThat(service.triggerBlueprint("user", "session").getStatus()).isEqualTo("running");

        var queued = ArgumentCaptor.forClass(Runnable.class);
        verify(taskExecutor).execute(queued.capture());
        verifyNoInteractions(geminiService);
        when(geminiService.generateBlueprint(anyString(), anyString(), anyString(), anyString()))
                .thenReturn(List.of(new BlueprintCompetency("java", "Java", 1, List.of("L1"), 1, 2)));
        when(mongoTemplate.updateFirst(any(Query.class), any(Update.class), eq(BlueprintDocument.class)))
                .thenReturn(UpdateResult.acknowledged(1, 1L, null));

        queued.getValue().run();

        var published = ArgumentCaptor.forClass(Update.class);
        verify(mongoTemplate).updateFirst(any(Query.class), published.capture(), eq(BlueprintDocument.class));
        assertThat(published.getValue().getUpdateObject().get("$set", org.bson.Document.class))
                .containsEntry("status", "done").containsEntry("total_questions", 2);
        verify(mongoTemplate).updateFirst(any(Query.class), any(Update.class), eq(SessionDocument.class));
    }

    @Test
    void usesExistingPlanOnlyWhenInputVersionsMatch() {
        SessionDocument session = draft();
        when(sessionRepository.findByIdAndUserId("session", "user")).thenReturn(Optional.of(session));
        var done = BlueprintDocument.builder()
                .id("blueprint")
                .status("done")
                .updatedAt(Instant.now())
                .cvVersion(1)
                .jdVersion(1)
                .totalQuestions(8)
                .build();
        when(blueprintRepository.findBySessionIdAndUserId("session", "user")).thenReturn(Optional.of(done));

        assertThat(service.triggerBlueprint("user", "session").getTotalQuestions()).isEqualTo(8);
        verifyNoInteractions(taskExecutor, geminiService);
        session.setJdVersion(2);
        assertThat(service.getBlueprint("user", "session").isStale()).isTrue();
        assertThat(service.triggerBlueprint("user", "session").getStatus()).isEqualTo("running");
        verify(taskExecutor).execute(any(Runnable.class));
    }

    private SessionDocument draft() {
        return SessionDocument.builder().id("session").userId("user").status("draft")
                .cvVersion(1).jdVersion(1).build();
    }
}
