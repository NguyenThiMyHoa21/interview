package com.intervia.service;

import com.intervia.config.ApiException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;

class VieNeuServiceTest {
    private static final String SPEECH_URL = "https://api.vieneu.io/api/v1/audio/speech";
    private MockRestServiceServer server;
    private RestClient client;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        client = builder.build();
    }

    @Test
    void sendsPlainTextWithSelectedVoiceAndReturnsAudio() {
        byte[] mp3 = {49, 50, 51};
        server.expect(requestTo(SPEECH_URL))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header(HttpHeaders.AUTHORIZATION, "Bearer synthetic-key"))
                .andExpect(content().json("""
                        {"model":"vieneu-v4","voice":"ban-mai",
                         "input":"Hãy giải thích record trong Java.","response_format":"mp3"}
                        """))
                .andRespond(withSuccess(mp3, MediaType.parseMediaType("audio/mpeg")));

        VieNeuService service = new VieNeuService("synthetic-key", "duyen-ha-my", client);
        assertThat(service.synthesize("Hãy giải thích `record` trong **Java**.", "ban-mai"))
                .containsExactly(mp3);
        server.verify();
    }

    @Test
    void skipsTheRemoteCallWhenNoKeyIsConfigured() {
        VieNeuService service = new VieNeuService("", "duyen-ha-my", client);

        assertThatExceptionOfType(ApiException.class)
                .isThrownBy(() -> service.synthesize("Câu hỏi mẫu", null))
                .extracting(ApiException::getCode)
                .isEqualTo("vieneu_not_configured");
        server.verify();
    }

    @Test
    void reportsRateLimitAndUsesTheConfiguredDefaultVoice() {
        server.expect(requestTo(SPEECH_URL))
                .andExpect(content().json("{\"voice\":\"duyen-ha-my\"}"))
                .andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS));
        VieNeuService service = new VieNeuService("synthetic-key", "duyen-ha-my", client);

        assertThatExceptionOfType(ApiException.class)
                .isThrownBy(() -> service.synthesize("Câu hỏi mẫu", ""))
                .extracting(ApiException::getCode)
                .isEqualTo("vieneu_rate_limit");
        server.verify();
    }
}
