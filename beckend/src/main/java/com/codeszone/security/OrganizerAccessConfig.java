package com.codeszone.security;

import com.codeszone.service.OrganizerException;
import com.codeszone.service.OrganizerService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.io.IOException;

/**
 * Every changing request under /api/assessments (and the create-access check) requires an approved organizer,
 * so assessment endpoints added later are protected by default.
 */
@Configuration
@RequiredArgsConstructor
public class OrganizerAccessConfig implements WebMvcConfigurer {

    private final OrganizerService organizers;

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new HandlerInterceptor() {
            @Override
            public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) throws IOException {
                String method = request.getMethod();
                boolean read = method.equals("GET") || method.equals("HEAD") || method.equals("OPTIONS");
                if (read && !request.getRequestURI().contains("/create-access")) return true;
                try {
                    Authentication auth = SecurityContextHolder.getContext().getAuthentication();
                    if (auth == null) throw new OrganizerException(401, "UNAUTHORIZED", "Please log in.");
                    organizers.requireApprovedOrganizer(auth.getName());
                    return true;
                } catch (OrganizerException e) {
                    // code and message are fixed server strings, so no JSON escaping is needed
                    response.setStatus(e.status());
                    response.setContentType("application/json");
                    response.getWriter().write("{\"error\":\"" + e.code() + "\",\"message\":\"" + e.getMessage() + "\"}");
                    return false;
                }
            }
        }).addPathPatterns("/api/assessments/**");
    }
}
