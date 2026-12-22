package com.intervia.service;

import com.intervia.config.GlobalExceptionHandler;
import com.intervia.controller.AuthController;
import com.intervia.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.http.HttpHeaders;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class AuthSignupTest {
    private final UserRepository users = mock(UserRepository.class);
    private final MongoTemplate mongo = mock(MongoTemplate.class);
    private final AuthService auth = new AuthService(users, mongo);
    private final MockMvc mvc = MockMvcBuilders
            .standaloneSetup(new AuthController(auth))
            .setControllerAdvice(new GlobalExceptionHandler())
            .build();

    @Test
    void createsAccountWithoutStartingSession() throws Exception {
        mvc.perform(post("/api/auth/signup")
                        .contentType("application/json")
                        .content("""
                                {"email":"demo@example.com","password":"DemoPass!123"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.user.email").value("demo@example.com"))
                .andExpect(header().doesNotExist(HttpHeaders.SET_COOKIE));

        verifyNoInteractions(mongo);
    }

    @Test
    void explainsInvalidCharactersBeforeCreatingAccount() throws Exception {
        mvc.perform(post("/api/auth/signup")
                        .contentType("application/json")
                        .content("""
                                {"email":"hòa@example.com","password":"MậtKhẩu!123"}
                                """))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.fields.email").isNotEmpty())
                .andExpect(jsonPath("$.error.fields.password").isNotEmpty());

        verifyNoInteractions(users, mongo);
    }
}
