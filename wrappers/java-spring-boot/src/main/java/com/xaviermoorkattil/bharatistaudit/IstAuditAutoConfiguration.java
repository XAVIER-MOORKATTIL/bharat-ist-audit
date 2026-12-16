package com.xaviermoorkattil.bharatistaudit;

import org.springframework.boot.autoconfigure.condition.ConditionalOnClass;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.filter.OncePerRequestFilter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import java.io.IOException;
import java.time.Instant;

/**
 * Optional Spring Boot auto-configuration. Active only when Spring Web is on
 * the classpath; the core classes work with plain Java (no Spring required).
 */
@Configuration
@ConditionalOnClass(HttpServletRequest.class)
public class IstAuditAutoConfiguration {

    @Bean
    @ConditionalOnMissingBean
    public BharatIstAudit bharatIstAudit() {
        return new BharatIstAudit();
    }

    @Bean
    @ConditionalOnMissingBean
    public OncePerRequestFilter istAuditFilter() {
        return new OncePerRequestFilter() {
            @Override
            protected void doFilterInternal(HttpServletRequest request,
                    HttpServletResponse response, FilterChain chain)
                    throws ServletException, IOException {
                BharatIstAudit.FormatIST ist = BharatIstAudit.formatIST(Instant.now());
                BharatIstAudit.AuditRecord rec = BharatIstAudit.auditRecord(ist.dateTime(), "UTC(NPLI)");
                response.setHeader("X-IST-Timestamp", ist.dateTime());
                response.setHeader("X-IST-Compliance-Receipt", rec.coherenceReceiptSha256());
                chain.doFilter(request, response);
            }
        };
    }
}
