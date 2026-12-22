package com.intervia.controller;

import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

@Controller
@Profile("hosted")
public class HostedFrontendController {
    @GetMapping({
            "/", "/login", "/signup", "/forgot-password", "/account", "/admin", "/library",
            "/library/cv/{id}", "/library/jd/{id}", "/sessions/new", "/sessions/{id}",
            "/sessions/{id}/match", "/sessions/{id}/plan", "/sessions/{id}/interview", "/sessions/{id}/review"
    })
    public String frontend() {
        return "forward:/index.html";
    }
}
