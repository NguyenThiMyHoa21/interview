package com.intervia.service;

import com.intervia.config.ApiException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.http.client.ClientHttpRequestFactoryBuilder;
import org.springframework.boot.http.client.ClientHttpRequestFactorySettings;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.time.Duration;
import java.util.Map;

@Slf4j
@Service
public class VieNeuService {
    private static final String SPEECH_URL = "https://api.vieneu.io/api/v1/audio/speech";
    private static final int MAX_INPUT_CHARS = 3500;

    private final String apiKey;
    private final String defaultVoice;
    private final RestClient client;

    @Autowired
    public VieNeuService(
            @Value("${intervia.vieneu.api-key}") String apiKey,
            @Value("${intervia.vieneu.voice}") String voice,
            RestClient.Builder builder
    ) {
        this(apiKey, voice, builder
                .requestFactory(ClientHttpRequestFactoryBuilder.jdk().build(
                        ClientHttpRequestFactorySettings.defaults()
                                .withConnectTimeout(Duration.ofSeconds(3))
                                .withReadTimeout(Duration.ofSeconds(12))))
                .build());
    }

    VieNeuService(String apiKey, String voice, RestClient client) {
        this.apiKey = apiKey.strip();
        this.defaultVoice = voice;
        this.client = client;
    }

    public byte[] synthesize(String rawText, String requestedVoice) {
        if (apiKey.isEmpty()) {
            throw new ApiException("vieneu_not_configured", HttpStatus.SERVICE_UNAVAILABLE,
                    "VieNeu chưa có API key. Thêm VIENEU_API_KEY vào file .env rồi khởi động lại backend.");
        }
        String voice = defaultVoice;
        if (requestedVoice != null && !requestedVoice.isBlank()) {
            if (!requestedVoice.matches("[a-z0-9][a-z0-9_-]{0,89}")) {
                throw new ApiException("invalid_voice", HttpStatus.BAD_REQUEST, "Mã giọng VieNeu không hợp lệ.");
            }
            voice = requestedVoice;
        }

        String text = rawText
                .replaceAll("(?s)```.*?```", " ")
                .replaceAll("\\[([^\\]]+)\\]\\(https?://[^)]+\\)", "$1")
                .replaceAll("https?://\\S+", " ")
                .replaceAll("[`#*~>]", "")
                .strip();
        if (text.isEmpty() || text.length() > MAX_INPUT_CHARS) {
            throw new ApiException("speech_input_invalid", HttpStatus.UNPROCESSABLE_ENTITY,
                    "Nội dung câu hỏi không phù hợp để VieNeu đọc.");
        }

        try {
            ResponseEntity<byte[]> response = client.post()
                    .uri(SPEECH_URL)
                    .headers(headers -> headers.setBearerAuth(apiKey))
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("model", "vieneu-v4", "input", text, "voice", voice, "response_format", "mp3"))
                    .retrieve()
                    .toEntity(byte[].class);
            byte[] audio = response.getBody();
            MediaType type = response.getHeaders().getContentType();
            if (audio != null && audio.length > 0 && type != null && "audio".equals(type.getType())) {
                return audio;
            }
        } catch (RestClientResponseException e) {
            int status = e.getStatusCode().value();
            log.warn("VieNeu speech request failed with HTTP {}", status);
            if (status == 429) {
                throw new ApiException("vieneu_rate_limit", HttpStatus.TOO_MANY_REQUESTS,
                        "VieNeu đã đạt giới hạn lượt đọc. Bạn thử lại sau.");
            }
            if (status == 401 || status == 403) {
                throw new ApiException("vieneu_access_denied", HttpStatus.SERVICE_UNAVAILABLE,
                        "VieNeu từ chối yêu cầu. Hãy kiểm tra API key và hạn mức tài khoản.");
            }
        } catch (RestClientException e) {
            log.warn("VieNeu speech request could not be completed");
        }
        throw new ApiException("vieneu_unavailable", HttpStatus.BAD_GATEWAY,
                "VieNeu chưa tạo được giọng đọc. Bấm Nhắc lại để thử lại.");
    }
}
