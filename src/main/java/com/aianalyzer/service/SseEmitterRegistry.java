package com.aianalyzer.service;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@Service
public class SseEmitterRegistry {

    private static final Logger log = LoggerFactory.getLogger(SseEmitterRegistry.class);
    private static final long SSE_TIMEOUT_MS = 30L * 60L * 1000L;

    private final Map<Long, List<SseEmitter>> emittersByRun = new ConcurrentHashMap<>();

    public SseEmitter subscribe(Long runId) {
        SseEmitter emitter = new SseEmitter(SSE_TIMEOUT_MS);
        emittersByRun.computeIfAbsent(runId, id -> new CopyOnWriteArrayList<>()).add(emitter);

        emitter.onCompletion(() -> remove(runId, emitter));
        emitter.onTimeout(() -> remove(runId, emitter));
        emitter.onError(ex -> {
            log.debug("SSE connection closed for run {}: {}", runId, ex.getMessage());
            remove(runId, emitter);
        });

        try {
            emitter.send(SseEmitter.event()
                    .name("connected")
                    .data(Map.of("runId", runId), MediaType.APPLICATION_JSON));
        } catch (IOException ex) {
            log.warn("Failed initial SSE handshake for run {}: {}", runId, ex.getMessage(), ex);
            remove(runId, emitter);
        }
        return emitter;
    }

    public void publish(Long runId, String eventName, Object payload) {
        List<SseEmitter> list = emittersByRun.get(runId);
        if (list == null || list.isEmpty()) {
            return;
        }
        for (SseEmitter emitter : list) {
            try {
                emitter.send(SseEmitter.event()
                        .name(eventName)
                        .data(payload, MediaType.APPLICATION_JSON));
            } catch (IOException ex) {
                log.warn("Removing disconnected SSE emitter for run {}: {}", runId, ex.getMessage(), ex);
                remove(runId, emitter);
            }
        }
    }

    private void remove(Long runId, SseEmitter emitter) {
        List<SseEmitter> list = emittersByRun.get(runId);
        if (list != null) {
            list.remove(emitter);
            if (list.isEmpty()) {
                emittersByRun.remove(runId, list);
            }
        }
    }
}
